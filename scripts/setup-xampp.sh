#!/usr/bin/env bash
# Pasang reverse proxy Apache XAMPP Linux; tidak menyalin repo ke htdocs.
set -euo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
XAMPP_DIR="/opt/lampp"
MAIN_CONF="$XAMPP_DIR/etc/httpd.conf"
PROXY_CONF="$XAMPP_DIR/etc/extra/httpd-revolt.conf"
INCLUDE_LINE='Include "etc/extra/httpd-revolt.conf"'
LAN_SUBNET="${1:-}"

if (( $# > 1 )); then
    echo 'Pemakaian: sudo bash scripts/setup-xampp.sh [subnet-IPv4-LAN/CIDR]' >&2
    exit 1
fi
if [[ -n "$LAN_SUBNET" ]]; then
    # Validasi sebelum subnet dipakai sebagai argumen ufw.
    if [[ ! "$LAN_SUBNET" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}/([0-9]|[12][0-9]|3[0-2])$ ]]; then
        echo 'Subnet harus berformat IPv4/CIDR, misalnya 192.168.1.0/24.' >&2
        exit 1
    fi
    IFS=./ read -r a b c d prefix <<< "$LAN_SUBNET"
    for octet in "$a" "$b" "$c" "$d"; do
        if (( 10#$octet > 255 )); then
            echo 'Oktet subnet IPv4 tidak valid.' >&2
            exit 1
        fi
    done
fi
if (( EUID != 0 )); then
    echo 'Pemasangan ke /opt/lampp dan perubahan firewall memerlukan sudo.' >&2
    echo 'Jalankan: sudo bash scripts/setup-xampp.sh [subnet-LAN/CIDR]' >&2
    exit 1
fi
if [[ ! -f "$MAIN_CONF" || ! -x "$XAMPP_DIR/bin/apachectl" ]]; then
    echo 'XAMPP Linux tidak ditemukan di /opt/lampp.' >&2
    exit 1
fi

# Pastikan backend ReVolt tersedia sebelum mengubah situs pada port 80.
HEALTH="$(curl --noproxy '*' --fail --silent --show-error --max-time 5 \
    http://127.0.0.1:3000/api/public/health)"
if [[ "$HEALTH" != *'"status":"ok"'* ]]; then
    echo 'Backend ReVolt belum siap. Jalankan npm start dengan PORT=3000 dari repo.' >&2
    exit 1
fi
"$XAMPP_DIR/bin/apachectl" -t

BACKUP_DIR="$(mktemp -d "$XAMPP_DIR/etc/revolt-backup.XXXXXXXX")"
cp -p -- "$MAIN_CONF" "$BACKUP_DIR/httpd.conf"
HAD_PROXY_CONF=0
if [[ -f "$PROXY_CONF" ]]; then
    cp -p -- "$PROXY_CONF" "$BACKUP_DIR/httpd-revolt.conf"
    HAD_PROXY_CONF=1
fi
rollback() {
    trap - ERR
    cp -p -- "$BACKUP_DIR/httpd.conf" "$MAIN_CONF"
    if (( HAD_PROXY_CONF )); then
        cp -p -- "$BACKUP_DIR/httpd-revolt.conf" "$PROXY_CONF"
    else
        unlink -- "$PROXY_CONF"
    fi
    "$XAMPP_DIR/bin/apachectl" -t && "$XAMPP_DIR/bin/apachectl" -k graceful
    echo "Pemasangan gagal; konfigurasi Apache dipulihkan dari $BACKUP_DIR." >&2
    exit 1
}
trap rollback ERR
install -m 0644 -- "$PROJECT_DIR/deploy/xampp/revolt.conf" "$PROXY_CONF"
if ! grep -Fqx -- "$INCLUDE_LINE" "$MAIN_CONF"; then
    printf '\n# ReVolt: reverse proxy Node.js untuk localhost dan LAN\n%s\n' "$INCLUDE_LINE" >> "$MAIN_CONF"
fi
"$XAMPP_DIR/bin/apachectl" -t
"$XAMPP_DIR/bin/apachectl" -k graceful

# Reload graceful memerlukan waktu singkat sebelum worker baru melayani request.
curl --noproxy '*' --fail --silent --show-error --retry 5 --retry-delay 1 \
    --retry-all-errors --max-time 5 http://127.0.0.1/api/public/health > /dev/null
HEALTH="$(curl --noproxy '*' --fail --silent --show-error --max-time 5 \
    http://127.0.0.1/api/public/health)"
if [[ "$HEALTH" != *'"status":"ok"'* ]]; then
    echo 'Port 80 belum meneruskan request ke ReVolt.' >&2
    rollback
fi
trap - ERR
echo "Konfigurasi Apache aktif. Backup: $BACKUP_DIR"

# Hanya buka HTTP dari subnet yang diminta; aturan firewall lain tetap berlaku.
if [[ -n "$LAN_SUBNET" ]] && command -v ufw > /dev/null; then
    UFW_STATUS="$(LC_ALL=C ufw status)"
    if [[ "$UFW_STATUS" == 'Status: active'* ]]; then
        ufw allow from "$LAN_SUBNET" to any port 80 proto tcp comment 'ReVolt LAN via XAMPP'
    fi
fi
echo 'ReVolt: http://localhost/ (komputer ini), http://IP-KOMPUTER/ (perangkat satu LAN).'
echo 'Server Node pada port 3000 harus tetap berjalan: npm start.'
