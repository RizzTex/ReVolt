import { hitungBarangPerKategori } from '../structures/recursion.js';

// Faktor CO2 (kg CO2 per unit). Angka kasar sementara — override lewat .env
// tanpa mengubah kode: CO2_PER_ITEM_KG, CO2_PER_KG_LOGAM.
const CO2_PER_ITEM_KG = Number(process.env.CO2_PER_ITEM_KG ?? 2.5);
const CO2_PER_KG_LOGAM = Number(process.env.CO2_PER_KG_LOGAM ?? 1.5);

export class ImpactService {
  constructor(db, memory) {
    this.db = db;
    this.memory = memory;
  }

  getImpactSummary() {
    // 1. Total barang per program
    const items = this.db.prepare('SELECT id, kategori_id, status FROM items').all();

    // Mapping status ke program
    const perProgram = {
      penjualan: 0,
      donasi: 0,
      service: 0,
      daur_ulang_logam: 0,
      residu: 0,
    };

    let totalTerjual = 0;
    let totalDidonasikan = 0;

    for (const item of items) {
      if (['TAYANG_JUAL', 'DIPESAN', 'TERJUAL', 'SELESAI'].includes(item.status)) {
        perProgram.penjualan++;
        if (['TERJUAL', 'SELESAI'].includes(item.status)) totalTerjual++;
      } else if (['SIAP_DONASI', 'DIDONASIKAN'].includes(item.status)) {
        perProgram.donasi++;
        if (item.status === 'DIDONASIKAN') totalDidonasikan++;
      } else if (['ANTRE_SERVICE', 'MENUNGGU_KEPUTUSAN', 'KOMPONEN_TERSEDIA'].includes(item.status)) {
        perProgram.service++;
      } else if (['DAUR_ULANG', 'SCAN_LOGAM', 'LOT_LOGAM', 'DIKIRIM_SMELTER'].includes(item.status)) {
        perProgram.daur_ulang_logam++;
      } else if (item.status === 'RESIDU') {
        perProgram.residu++;
      }
    }

    // 2. kg_logam dari metal_lots
    const lotRow = this.db.prepare('SELECT COALESCE(SUM(berat), 0) AS total_kg FROM metal_lots').get();
    const kgLogam = Number(lotRow.total_kg || 0);

    // 3. Estimasi CO2 secara rekursif per cabang Tree Kategori
    // CO2 per item dihitung dari bobot kategori (2.5 kg CO2 per barang terkelola, default)
    const categoryTree = this.memory.getTreeKategori();
    const itemsForRecursion = items.map(i => ({ category_id: i.kategori_id }));

    // Hitung per cabang utama (level 1 / children dari root)
    const breakdownPerCabang = [];
    let totalItemsTree = 0;

    if (categoryTree && categoryTree.root) {
      const children = categoryTree.root.children || [];
      for (const childNode of children) {
        const countInSubtree = hitungBarangPerKategori(childNode, itemsForRecursion);
        const co2Subtree = countInSubtree * CO2_PER_ITEM_KG;
        totalItemsTree += countInSubtree;
        breakdownPerCabang.push({
          kategori_id: childNode.id,
          nama: childNode.data?.name || childNode.data?.nama || String(childNode.id),
          jumlah_barang: countInSubtree,
          estimasi_co2_kg: co2Subtree,
        });
      }
    }

    // Total CO2 diselamatkan = (total barang terkelola * faktor item) + (kg_logam * faktor logam)
    const estimasiCO2Total = (items.length * CO2_PER_ITEM_KG) + (kgLogam * CO2_PER_KG_LOGAM);

    return {
      barang_per_program: perProgram,
      total_terjual: totalTerjual,
      total_didonasikan: totalDidonasikan,
      kg_logam: kgLogam,
      estimasi_co2_kg: estimasiCO2Total,
      breakdown_rekursif_kategori: breakdownPerCabang,
    };
  }
}
