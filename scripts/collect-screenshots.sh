#!/usr/bin/env bash
# Kumpulkan screenshot bukti ke Docs/screenshots/ (berkas .scratch di-gitignore).
# Idempoten: aman diulang. Hanya screenshot yang dipakai README.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

OUT="Docs/screenshots"
mkdir -p "$OUT"

# copy <sumber> <nama-tujuan> <lebar>
copy() {
  local src="$1" dst="$OUT/$2" w="${3:-900}"
  if [ ! -f "$src" ]; then echo "SKIP (tidak ada): $src"; return; fi
  magick "$src" -resize "${w}x>" -strip -quality 78 "$dst" 2>/dev/null || cp "$src" "$dst"
}

# Marketplace publik
copy .scratch/10a-index-1280.png   10a-beranda-900.png   900
copy .scratch/10a-detail-1280.png  10a-detail-900.png    900
copy .scratch/10a-parts-1280.png   10a-part-900.png      900
copy .scratch/10a-index-390.png    10a-beranda-390.png   390

# Pengguna & petugas posko
copy .scratch/10b-upload-desktop.png              10b-upload-900.png               900
copy .scratch/10b-upload-390.png                  10b-upload-390.png               390
copy .scratch/screens-10d2/petugas-konfirmasi-1280.png     10d-petugas-konfirmasi-900.png   900
copy .scratch/screens-10d2/petugas-pengecekan-1280.png     10d-petugas-pengecekan-900.png   900
copy .scratch/screens-10d2/petugas-scan-simulator-1280.png 10d-petugas-scan-simulator-900.png 900

# Driver & admin
copy .scratch/screens-10d2/driver-tugas-1280.png  10d-driver-tugas-900.png  900
copy .scratch/screens-10ef/admin/keputusan-1280.png 10e-admin-keputusan-900.png 900
copy .scratch/screens-10ef/admin/armada-1280.png    10e-admin-armada-900.png    900
copy .scratch/screens-10ef/admin/dampak-1280.png    10e-admin-dampak-900.png    900
copy .scratch/screens-10ef/lab/admin-desktop.png    10f-lab-900.png             900

# Peta MapLibre 2D/3D (tangkapan verifikasi terakhir)
copy .scratch/verify-map/shot-2d.png        10g-map-2d-900.png      900
copy .scratch/verify-map/shot-3d.png        10g-map-3d-900.png      900
copy .scratch/verify-map/shot-driver-3d.png 10g-driver-peta-3d.png  900

echo "jumlah: $(find "$OUT" -name '*.png' | wc -l) berkas, $(du -sh "$OUT" | cut -f1)"
