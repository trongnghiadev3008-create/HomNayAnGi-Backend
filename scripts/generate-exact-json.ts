import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

dotenv.config();

export interface ExportFoodItem {
  id: string;
  name: string;
  category: string;
  mainGroup: string;
  subCategory: string;
  price: number;
  rarity: string;
  isVegetarian: boolean;
  rating: number;
  imageUrl: string;
  description: string;
  restaurantName: string;
  restaurantAddress: string;
  lat: number;
  lng: number;
  restaurant: {
    name: string;
    address: string;
    lat: number;
    lng: number;
  };
}

const SEARCH_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const MOBILE_UA = 'okhttp/4.12.0';
const ALLOWED_CT = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

// Bỏ qua các domain chặn hotlink/mobile hoặc ảnh vector/icon
const BANNED_URL_PATTERNS = [
  /wikimedia\.org/i,
  /wikipedia\.org/i,
  /fbsbx\.com/i,
  /fbcdn\.net/i,
  /instagram\.com/i,
  /tiktokcdn\.com/i,
  /pinterest\.com/i,
  /alicdn\.com/i,
  /\.svg(\?|$)/i,
  /\.gif(\?|$)/i,
  /\.tiff?(\?|$)/i,
  /\.ico(\?|$)/i,
  /logo/i,
  /icon/i,
  /avatar/i,
  /placeholder/i,
  /photo_unavailable/i,
];

// Làm rõ nghĩa các tên trái cây / món đơn từ để công cụ tìm kiếm trả về đúng đĩa thức ăn / quả thật
const EXACT_SEARCH_PHRASE_OVERRIDES: Record<string, string> = {
  Chuối: 'Quả chuối chín trái cây',
  Cam: 'Quả cam tươi bổ múi',
  Cóc: 'Quả cóc xanh chấm muối ớt',
  Ổi: 'Quả ổi tươi giòn',
  'Dưa hấu': 'Đĩa dưa hấu đỏ tươi',
  Quýt: 'Quả quýt chín tươi',
  'Thanh long': 'Quả thanh long cắt miếng',
  Nhãn: 'Quả nhãn tươi bóc vỏ',
  'Mãng cầu ta': 'Quả na mãng cầu ta chín',
  'Xoài chín': 'Xoài chín vàng cắt miếng',
  'Chôm chôm': 'Quả chôm chôm chín đỏ',
  'Vú sữa': 'Quả vú sữa chín bổ đôi',
  Táo: 'Quả táo đỏ tươi',
  'Roi mận miền Nam': 'Quả mận đỏ miền Nam trái cây',
  Vải: 'Quả vải thiều chín đỏ',
  'Thơm dứa': 'Quả dứa thơm gọt sẵn',
  Mít: 'Múi mít chín vàng',
  'Dưa lưới': 'Dưa lưới cắt miếng',
  Bưởi: 'Múi bưởi tươi',
  'Đu đủ': 'Đu đủ chín bổ miếng',
  Sapoche: 'Quả hồng xiêm sapoche chín',
  'Măng cụt': 'Quả măng cụt bóc vỏ',
  Nho: 'Chùm nho tươi',
  'Sầu riêng': 'Múi sầu riêng vàng cơm dày',
  'Dưa chuột': 'Đĩa dưa chuột chẻ tươi',
  'Lạc rang': 'Đĩa lạc rang muối giòn',
};

function buildSearchQuery(food: { name: string; mainGroup: string; subCategory: string }): string {
  if (EXACT_SEARCH_PHRASE_OVERRIDES[food.name]) {
    return EXACT_SEARCH_PHRASE_OVERRIDES[food.name];
  }
  const cleanName = food.name.replace(/\(.*?\)/g, '').trim();
  if (food.mainGroup === 'Đồ uống') {
    return `Ly ${cleanName}`;
  }
  return `Món ${cleanName}`;
}

function hasAllowedImageExtension(url: string): boolean {
  const pathPart = url.split('?')[0].split('#')[0].toLowerCase();
  return /\.(jpe?g|png|webp)$/i.test(pathPart);
}

function normalizeUrlHref(rawUrl: string): string {
  try {
    return new URL(rawUrl.trim()).href;
  } catch {
    return rawUrl.trim();
  }
}

function isUrlAllowed(url: string): boolean {
  if (!url.startsWith('https://')) return false;
  if (!hasAllowedImageExtension(url)) return false;
  for (const rx of BANNED_URL_PATTERNS) {
    if (rx.test(url)) return false;
  }
  return true;
}

/**
 * Kiểm tra HTTP GET thực tế (status === 200) không gửi Referer (chống hotlink block)
 * và dùng User-Agent mobile okhttp để đảm bảo tải mượt trên cả Web Admin lẫn App Android
 */
async function verifyDirectImageHttp200(url: string): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7500);
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': MOBILE_UA,
        Accept: 'image/webp,image/png,image/jpeg,*/*;q=0.8',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.status !== 200) {
      try {
        await res.body?.cancel();
      } catch {}
      return false;
    }

    for (const rx of BANNED_URL_PATTERNS) {
      if (rx.test(res.url)) {
        try {
          await res.body?.cancel();
        } catch {}
        return false;
      }
    }

    const ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_CT.has(ct)) {
      try {
        await res.body?.cancel();
      } catch {}
      return false;
    }

    const buf = await res.arrayBuffer();
    // Ảnh thật tối thiểu >= 8KB để loại bỏ ảnh rỗng 1x1 hoặc ảnh lỗi
    return buf.byteLength >= 8000;
  } catch {
    return false;
  }
}

/**
 * 1. Tìm kiếm trên Bing Image Search (không cần API key, hỗ trợ tiếng Việt cực chuẩn)
 */
async function searchBingImages(query: string): Promise<string[]> {
  try {
    const searchUrl = `https://www.bing.com/images/async?q=${encodeURIComponent(
      query
    )}&first=1&count=30&mkt=vi-VN&adlt=moderate`;
    const res = await fetch(searchUrl, {
      headers: {
        'User-Agent': SEARCH_UA,
        'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
      },
    });
    if (!res.ok) return [];
    const html = await res.text();
    const decoded = html.replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    const urls: string[] = [];
    const regex = /"murl":"(https:\/\/[^"]+)"/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(decoded)) !== null) {
      const candidate = normalizeUrlHref(match[1]);
      if (isUrlAllowed(candidate) && !urls.includes(candidate)) {
        urls.push(candidate);
      }
    }
    return urls;
  } catch {
    return [];
  }
}

/**
 * 2. Fallback qua DuckDuckGo Image Search (lấy vqd token rồi gọi i.js công khai)
 */
async function searchDuckDuckGoImages(query: string): Promise<string[]> {
  try {
    const tokenRes = await fetch(`https://duckduckgo.com/?q=${encodeURIComponent(query)}&iax=images&ia=images`, {
      headers: { 'User-Agent': SEARCH_UA },
    });
    if (!tokenRes.ok) return [];
    const pageText = await tokenRes.text();
    const vqdMatch = pageText.match(/vqd=['"]?([\d-]+)['"]?/);
    if (!vqdMatch?.[1]) return [];

    const apiRes = await fetch(
      `https://duckduckgo.com/i.js?l=vn-vi&o=json&q=${encodeURIComponent(query)}&vqd=${vqdMatch[1]}&f=,,,&p=1`,
      {
        headers: {
          'User-Agent': SEARCH_UA,
          Referer: 'https://duckduckgo.com/',
        },
      }
    );
    if (!apiRes.ok) return [];
    const data = await apiRes.json();
    const urls: string[] = [];
    for (const item of data?.results || []) {
      const u = String(item?.image || '').trim();
      if (isUrlAllowed(u) && !urls.includes(u)) {
        urls.push(u);
      }
    }
    return urls;
  } catch {
    return [];
  }
}

/**
 * 3. Fallback qua Openverse Public Image Search API (không cần API key)
 */
async function searchOpenverseImages(query: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(
        query
      )}&excluded_source=wikimedia&extension=jpg,jpeg,png,webp&page_size=20`
    );
    if (!res.ok) return [];
    const data = await res.json();
    const urls: string[] = [];
    for (const item of data?.results || []) {
      const u = String(item?.url || '').trim();
      if (isUrlAllowed(u) && !urls.includes(u)) {
        urls.push(u);
      }
    }
    return urls;
  } catch {
    return [];
  }
}

async function findFirstExactImage(
  food: ExportFoodItem,
  usedUrls: Set<string>
): Promise<string> {
  const primaryQuery = buildSearchQuery(food);
  const exactNameQuery = food.name;

  // Thử lần lượt: Bing (với cụm từ món ăn chuẩn) -> Bing (tên gốc) -> DuckDuckGo -> Openverse
  const candidateSources: Array<() => Promise<string[]>> = [
    () => searchBingImages(primaryQuery),
    () => searchBingImages(exactNameQuery),
    () => searchDuckDuckGoImages(primaryQuery),
    () => searchOpenverseImages(exactNameQuery),
  ];

  for (const fetchCandidates of candidateSources) {
    const candidates = await fetchCandidates();
    for (const url of candidates) {
      if (usedUrls.has(url)) continue;
      // Dự trữ trước để tránh 2 worker song song chọn trùng 1 URL
      usedUrls.add(url);
      const ok = await verifyDirectImageHttp200(url);
      if (ok) {
        return url;
      }
      usedUrls.delete(url);
    }
  }

  // Nếu vẫn chưa có mà ảnh hiện tại của món đã hợp lệ HTTP 200 thì giữ lại
  if (isUrlAllowed(food.imageUrl) && !usedUrls.has(food.imageUrl)) {
    if (await verifyDirectImageHttp200(food.imageUrl)) {
      usedUrls.add(food.imageUrl);
      return food.imageUrl;
    }
  }

  throw new Error(`Không tìm được ảnh trực tiếp HTTP 200 cho ${food.id}: ${food.name}`);
}

async function load365Foods(): Promise<ExportFoodItem[]> {
  const dbUrl = process.env.DATABASE_URL || '';
  if (dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://')) {
    try {
      const prisma = new PrismaClient();
      const rows = await prisma.food.findMany({ orderBy: { id: 'asc' } });
      await prisma.$disconnect();
      if (rows.length > 0) {
        console.log(`📦 Đã đọc ${rows.length} món ăn trực tiếp từ PostgreSQL.`);
        return rows.map((f) => ({
          id: f.id,
          name: f.name,
          category: f.mainGroup,
          mainGroup: f.mainGroup,
          subCategory: f.subCategory,
          price: f.price,
          rarity: f.rarity,
          isVegetarian: f.isVegetarian,
          rating: f.rating,
          imageUrl: f.imageUrl,
          description: f.description,
          restaurantName: f.restaurantName,
          restaurantAddress: f.restaurantAddress,
          lat: f.lat,
          lng: f.lng,
          restaurant: {
            name: f.restaurantName,
            address: f.restaurantAddress,
            lat: f.lat,
            lng: f.lng,
          },
        }));
      }
    } catch (err) {
      console.warn('⚠️ Không kết nối trực tiếp được PostgreSQL từ local, đọc từ nguồn seed hiện tại:', err);
    }
  }

  const fallbackPath = fs.existsSync(path.resolve(process.cwd(), 'prisma/foods_exact_365.json'))
    ? path.resolve(process.cwd(), 'prisma/foods_exact_365.json')
    : path.resolve(process.cwd(), 'foods.json');

  const raw = JSON.parse(fs.readFileSync(fallbackPath, 'utf-8')) as any[];
  console.log(`📦 Đã đọc ${raw.length} món ăn từ ${fallbackPath}.`);

  return raw.map((item, idx) => {
    const mainGroup = item.mainGroup || item.category || 'Bữa chính';
    const restaurantName = item.restaurantName ?? item.restaurant?.name ?? 'Quán Ngon Sài Gòn';
    const restaurantAddress = item.restaurantAddress ?? item.restaurant?.address ?? 'TP. Hồ Chí Minh';
    const lat = Number(item.lat ?? item.restaurant?.lat ?? 10.7769);
    const lng = Number(item.lng ?? item.restaurant?.lng ?? 106.7009);

    return {
      id: item.id || `food_${String(idx + 1).padStart(3, '0')}`,
      name: item.name,
      category: mainGroup,
      mainGroup,
      subCategory: item.subCategory || 'Khác',
      price: Number(item.price) || 0,
      rarity: (item.rarity || 'THƯỜNG').toUpperCase().trim(),
      isVegetarian: Boolean(item.isVegetarian),
      rating: Number(item.rating ?? 4.8),
      imageUrl: item.imageUrl || '',
      description: item.description || '',
      restaurantName,
      restaurantAddress,
      lat,
      lng,
      restaurant: {
        name: restaurantName,
        address: restaurantAddress,
        lat,
        lng,
      },
    };
  });
}

async function upsertToPostgresIfConfigured(foods: ExportFoodItem[]): Promise<void> {
  const dbUrl = process.env.DATABASE_URL || '';
  if (!dbUrl.startsWith('postgres://') && !dbUrl.startsWith('postgresql://')) {
    console.log(
      `ℹ️ DATABASE_URL trong .env hiện là "${dbUrl}". Đã lưu dữ liệu vào foods_import_365.json và prisma/foods_exact_365.json (autoSeed chỉ nạp khi bảng Food rỗng).`
    );
    return;
  }

  const forceOverwrite = process.argv.includes('--force-db-overwrite');
  const prisma = new PrismaClient();
  try {
    const existingCount = await prisma.food.count();
    if (existingCount > 0 && !forceOverwrite) {
      console.log(
        `📦 Bảng Food trên PostgreSQL hiện đã có ${existingCount} món ăn — bỏ qua tự động upsert để bảo toàn chỉnh sửa của Admin (truyền --force-db-overwrite nếu muốn ghi đè).`
      );
      return;
    }

    if (existingCount === 0) {
      const payload = foods.map((item) => ({
        id: item.id,
        name: item.name,
        price: item.price,
        mainGroup: item.mainGroup,
        subCategory: item.subCategory,
        rarity: item.rarity,
        isVegetarian: item.isVegetarian,
        rating: item.rating,
        imageUrl: item.imageUrl,
        description: item.description,
        restaurantName: item.restaurantName,
        restaurantAddress: item.restaurantAddress,
        lat: item.lat,
        lng: item.lng,
      }));
      await prisma.food.createMany({ data: payload, skipDuplicates: true });
      console.log(`🎉 Đã nạp mới thành công ${await prisma.food.count()} món ăn vào PostgreSQL!`);
      return;
    }

    console.log('🔄 Đang upsert toàn bộ 365 món từ foods_import_365.json vào PostgreSQL (--force-db-overwrite)...');
    const chunkSize = 50;
    for (let i = 0; i < foods.length; i += chunkSize) {
      const chunk = foods.slice(i, i + chunkSize);
      await prisma.$transaction(
        chunk.map((item) => {
          const dbData = {
            id: item.id,
            name: item.name,
            price: item.price,
            mainGroup: item.mainGroup,
            subCategory: item.subCategory,
            rarity: item.rarity,
            isVegetarian: item.isVegetarian,
            rating: item.rating,
            imageUrl: item.imageUrl,
            description: item.description,
            restaurantName: item.restaurantName,
            restaurantAddress: item.restaurantAddress,
            lat: item.lat,
            lng: item.lng,
          };
          return prisma.food.upsert({
            where: { id: item.id },
            update: dbData,
            create: dbData,
          });
        })
      );
    }
    console.log(`🎉 Đã cập nhật thành công ${await prisma.food.count()} món ăn trong PostgreSQL!`);
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  const foods = await load365Foods();
  const usedUrls = new Set<string>();
  const concurrency = 5;
  let nextIdx = 0;
  let completed = 0;

  console.log(`🔍 Đang tìm kiếm ảnh kết quả đầu tiên khớp tên từng món & kiểm tra HTTP 200 cho ${foods.length} món...`);

  async function worker() {
    while (true) {
      const currentIdx = nextIdx++;
      if (currentIdx >= foods.length) break;
      const food = foods[currentIdx];
      const exactUrl = await findFirstExactImage(food, usedUrls);
      food.imageUrl = exactUrl;
      completed++;
      console.log(
        `[${String(completed).padStart(3, '0')}/${foods.length}] ${food.id} | ${food.name} -> ${exactUrl.slice(0, 75)}`
      );
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  // Sắp xếp chuẩn theo ID từ food_001 -> food_365
  foods.sort((a, b) => a.id.localeCompare(b.id));

  const importJsonPath = path.resolve(process.cwd(), 'foods_import_365.json');
  const rootFoodsPath = path.resolve(process.cwd(), 'foods.json');
  const prismaExactPath = path.resolve(process.cwd(), 'prisma/foods_exact_365.json');

  const jsonString = JSON.stringify(foods, null, 2);
  fs.writeFileSync(importJsonPath, jsonString, 'utf-8');
  fs.writeFileSync(rootFoodsPath, jsonString, 'utf-8');
  fs.writeFileSync(prismaExactPath, jsonString, 'utf-8');

  console.log(`\n✅ Đã lưu file Import hoàn chỉnh (365 món) tại: ${importJsonPath}`);
  console.log(`📊 Tổng số món: ${foods.length} | Số URL ảnh độc nhất HTTP 200: ${new Set(foods.map((x) => x.imageUrl)).size}`);

  console.log('\n=== MẪU 10 MÓN ĐẦU TIÊN TRONG foods_import_365.json ===');
  for (const f of foods.slice(0, 10)) {
    console.log(`${f.id} | ${f.name} | ${f.imageUrl}`);
  }

  await upsertToPostgresIfConfigured(foods);
}

main().catch((err) => {
  console.error('❌ Lỗi trong generate-exact-json.ts:', err);
  process.exit(1);
});
