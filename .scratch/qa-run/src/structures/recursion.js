/**
 * Recursive functions for tree operations.
 * Used for: total weight, CO2 estimation, items per category, B3 detection.
 * All functions have explicit base cases and are commented.
 * TreeNode expected to have: id, data, children[], parent.
 */

/**
 * Total berat komponen pada satu cabang (subtree).
 * Base case: node tanpa children → kembalikan berat node sendiri.
 * Recursive case: berat node + sum(totalBerat(child) untuk setiap child).
 *
 * @param {TreeNode} node - Root node of subtree
 * @param {Function} getWeight - Function to extract weight from node.data (default: node.data.berat || 0)
 * @returns {number} Total weight
 */
export function totalBerat(node, getWeight = n => n.data?.berat || 0) {
  // Base case: node is null/undefined
  if (!node) return 0;

  // Weight of current node
  let total = getWeight(node);

  // Recursive case: sum weights of all children
  if (node.children && node.children.length > 0) {
    for (const child of node.children) {
      total += totalBerat(child, getWeight);
    }
  }

  return total;
}

/**
 * Estimasi CO₂ per cabang (subtree).
 * Base case: node tanpa children → kembalikan CO₂ node sendiri.
 * Recursive case: CO₂ node + sum(totalCO2(child) untuk setiap child).
 * Faktor emisi: lihat SPEC bagian 8.6 (konstanta di impact.js).
 *
 * @param {TreeNode} node - Root node of subtree
 * @param {Function} getCO2 - Function to extract CO2 from node.data (default: node.data.co2 || 0)
 * @returns {number} Total CO2 estimation
 */
export function totalCO2(node, getCO2 = n => n.data?.co2 || 0) {
  // Base case: node is null/undefined
  if (!node) return 0;

  // CO2 of current node
  let total = getCO2(node);

  // Recursive case: sum CO2 of all children
  if (node.children && node.children.length > 0) {
    for (const child of node.children) {
      total += totalCO2(child, getCO2);
    }
  }

  return total;
}

/**
 * Hitung jumlah barang per kategori (subtree).
 * Base case: node tanpa children → kembalikan 1 jika node mewakili barang, 0 jika tidak.
 * Recursive case: count(node) + sum(hitungBarangPerKategori(child) untuk setiap child).
 *
 * @param {TreeNode} node - Root node of category subtree
 * @param {Array} items - Array of item objects with category_id
 * @returns {number} Number of items in this category and all subcategories
 */
export function hitungBarangPerKategori(node, items) {
  // Base case: node is null/undefined
  if (!node) return 0;

  // Count items directly in this category
  let count = 0;
  if (items && Array.isArray(items)) {
    for (const item of items) {
      if (item.category_id === node.id) count++;
    }
  }

  // Recursive case: sum counts from all subcategories
  if (node.children && node.children.length > 0) {
    for (const child of node.children) {
      count += hitungBarangPerKategori(child, items);
    }
  }

  return count;
}

/**
 * Cari kategori secara rekursif berdasarkan ID.
 * Base case: node.id === targetId → kembalikan node.
 * Base case: node tanpa children → kembalikan null.
 * Recursive case: cari di setiap child, kembalikan pertama yang ditemukan.
 *
 * @param {TreeNode} node - Root node to search from
 * @param {string|number} targetId - Category ID to find
 * @returns {TreeNode|null} Found node or null
 */
export function cariKategori(node, targetId) {
  // Base case: node is null/undefined
  if (!node) return null;

  // Base case: found target
  if (node.id === targetId) return node;

  // Recursive case: search in children
  if (node.children && node.children.length > 0) {
    for (const child of node.children) {
      const found = cariKategori(child, targetId);
      if (found) return found;
    }
  }

  // Not found in this subtree
  return null;
}

/**
 * Cek apakah kategori atau turunannya termasuk B3.
 * Kategori B3: "Baterai & Power Bank" dan "TV Tabung (CRT)" beserta seluruh turunannya.
 * Base case: node adalah kategori B3 → true.
 * Base case: node tanpa children → false (jika bukan B3).
 * Recursive case: true jika node B3 ATAU salah satu child mengandung B3.
 *
 * @param {TreeNode} node - Root node to check
 * @param {Set|Array} b3CategoryIds - Set/Array of B3 category IDs (default: known B3 IDs)
 * @returns {boolean} True if node or any descendant is B3
 */
export function adaB3(node, b3CategoryIds) {
  // Base case: node is null/undefined
  if (!node) return false;

  // Base case: this node is B3.
  // Pemanggil boleh kirim Set (punya .has), Array (.includes), atau null/undefined
  // untuk memakai default eksplisit di bawah.
  let isB3Id = false;
  if (b3CategoryIds && typeof b3CategoryIds.has === 'function') {
    isB3Id = b3CategoryIds.has(node.id);
  } else if (Array.isArray(b3CategoryIds)) {
    isB3Id = b3CategoryIds.includes(node.id);
  } else {
    isB3Id = node.id === 'baterai-power-bank' || node.id === 'tv-tabung-crt';
  }
  if (isB3Id) return true;

  // Also check by name as fallback (case-insensitive)
  const name = (node.data?.name || '').toLowerCase();
  if (name.includes('baterai') || name.includes('power bank') || name.includes('tv tabung') || name.includes('crt')) {
    return true;
  }

  // Recursive case: check all children
  if (node.children && node.children.length > 0) {
    for (const child of node.children) {
      if (adaB3(child, b3CategoryIds)) return true;
    }
  }

  return false;
}

/**
 * Get all descendant IDs of a node (including self).
 * Useful for checking if a category is ancestor of another.
 * Base case: node is null → empty array.
 * Recursive case: [node.id] + concat(getAllDescendantIds(child) for each child).
 *
 * @param {TreeNode} node - Root node
 * @returns {Array} Array of all descendant IDs including self
 */
export function getAllDescendantIds(node) {
  if (!node) return [];

  const ids = [node.id];
  if (node.children && node.children.length > 0) {
    for (const child of node.children) {
      ids.push(...getAllDescendantIds(child));
    }
  }
  return ids;
}

/**
 * Get path from root to target node (array of nodes).
 * Base case: node is target → [node].
 * Base case: node is null → null.
 * Recursive case: if child returns path, prepend current node.
 *
 * @param {TreeNode} node - Current node (start from root)
 * @param {string|number} targetId - Target node ID
 * @returns {Array|null} Path from root to target, or null
 */
export function getPathToNode(node, targetId) {
  if (!node) return null;
  if (node.id === targetId) return [node];

  if (node.children && node.children.length > 0) {
    for (const child of node.children) {
      const path = getPathToNode(child, targetId);
      if (path) return [node, ...path];
    }
  }
  return null;
}

/**
 * True bila node atau leluhurnya termasuk kategori B3 (SPEC 6.6:
 * "Baterai & Power Bank" dan "TV Tabung (CRT)" beserta seluruh turunannya).
 * Berbeda dari adaB3 yang menelusuri subtree ke bawah.
 *
 * @param {TreeNode} node - Node kategori barang (punya parent chain)
 * @returns {boolean}
 */
export function adaB3Leluhur(node) {
  // Base case: node null/undefined → bukan B3
  if (!node) return false;

  const isB3Name = (n) => {
    const name = (n.data?.name || '').toLowerCase();
    return name.includes('baterai') || name.includes('power bank') ||
      name.includes('tv tabung') || name.includes('crt');
  };

  // Telusuri node dan seluruh leluhurnya
  let current = node;
  while (current) {
    if (current.data?.is_b3 === 1 || isB3Name(current)) return true;
    current = current.parent;
  }

  return false;
}