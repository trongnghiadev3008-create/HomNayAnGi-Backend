import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

dotenv.config();

interface RawRestaurant {
  name?: string;
  address?: string;
  lat?: number;
  lng?: number;
}

export interface FoodSeedItem {
  id: string;
  name: string;
  price: number;
  mainGroup: string;
  subCategory: string;
  rarity: string;
  isVegetarian: boolean;
  rating: number;
  description: string;
  imageUrl: string;
  restaurantName: string;
  restaurantAddress: string;
  lat: number;
  lng: number;
  restaurant?: RawRestaurant;
}

const API_UA =
  'HomNayAnGiImageFetcher/1.0 (https://github.com/trongnghiadev3008-create/HomNayAnGi-Backend)';
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

// Từ khóa loại bỏ ảnh không phải món ăn (logo, bản đồ, xe cộ, nhà thờ, động vật hoang dã, chân dung...)
const BANNED_PATTERNS = [
  /\.svg$/i,
  /\.gif$/i,
  /\.tif+$/i,
  /\.pdf$/i,
  /\.webm$/i,
  /\.ogv$/i,
  /\blogo\b/i,
  /\bicon\b/i,
  /\bflag\b/i,
  /\bmap\b/i,
  /\bcoat_of_arms\b/i,
  /\bstamp\b/i,
  /\bcoin\b/i,
  /\bsign\b/i,
  /\bbanner\b/i,
  /\bdiagram\b/i,
  /\bchart\b/i,
  /\btittle\b/i,
  /\bstatue\b/i,
  /\bmonument\b/i,
  /\bchurch\b/i,
  /\bcathedral\b/i,
  /\btemple\b/i,
  /\bcanal\b/i,
  /\briver\b/i,
  /\bbridge\b/i,
  /\bautomobile\b/i,
  /\btoyota\b/i,
  /\bvehicle\b/i,
  /\baircraft\b/i,
  /\btrain\b/i,
  /\bstorefront\b/i,
  /\bexterior\b/i,
  /\bsupermarket\b/i,
  /\bvendor\b/i,
  /\bseller\b/i,
  /\bportrait\b/i,
  /\bpeople_of\b/i,
  /\bwoman\b/i,
  /\bpainting\b/i,
  /\bdrawing\b/i,
  /\billustration\b/i,
  /\bsketch\b/i,
  /\bherbarium\b/i,
  /\btaxonomy\b/i,
  /\blarva\b/i,
  /\binsect\b/i,
  /\btoad\b/i,
  /\bbufo\b/i,
  /\bamphibian\b/i,
  /\beagle\b/i,
  /\bhaliaeetus\b/i,
  /\blama_glama\b/i,
  /\bcamelid\b/i,
  /\bpigeon_in\b/i,
  /\blive_frog\b/i,
  /\bwikimedia\b/i,
  /\bcommons-logo\b/i,
  /\bquestion_book\b/i,
  /\bno_image\b/i,
  /\bplaceholder\b/i,
  /\bköhler\b/i,
  /\bnooten\b/i,
  /\bhulsdonck\b/i,
  /\binscribed\b/i,
  /\bmenu\b/i,
  /\bon_tree\b/i,
  /\b_tree\b/i,
  /\bholding_on_to_the_tree\b/i,
  /\bhoa_của\b/i,
  /\btea_leaf\b/i,
  /\bcashew_apples\b/i,
  /\bracks_laver\b/i,
  /\bsnack_stands\b/i,
  /\bfoodstand\b/i,
  /\buncooked\b/i,
  /\bpop-tart\b/i,
  /\bjackfruit_peel\b/i,
  /^thumbnail\.jpg$/i,
];

// Bắt buộc tên file hoặc danh mục Wikimedia Commons phải chứa ít nhất 1 tín hiệu thuộc ẩm thực/đồ ăn/thức uống/trái cây
const FOOD_SIGNAL_REGEX =
  /food|dish|cuisine|meal|cook|kitchen|gastronomy|culinary|breakfast|lunch|dinner|street food|soup|stew|broth|congee|porridge|noodle|vermicelli|pasta|spaghetti|tagliatelle|lasagna|macaroni|ramen|udon|soba|kalguksu|jajangmyeon|naengmyeon|pho|phở|bún|miến|hủ tiếu|hủ tíu|mì|nui|bánh|banh|bread|baguette|sandwich|burger|pizza|taco|burrito|quesadilla|wrap|dosa|bhature|naan|rice|cơm|com tam|xôi|xoi|risotto|biryani|omurice|bibimbap|gyudon|katsudon|oyakodon|unadon|chazuke|tendon|poke|meat|pork|char siu|shogayaki|jeyuk|bulgogi|samgyeopsal|galbi|tonkatsu|ribs|bacon|sausage|dồi|nem|chả|beef|steak|bò|chicken|poultry|gà|karaage|dakgalbi|samgyetang|tandoori|duck|vịt|squab|frog legs|ếch|offal|tripe|intestine|gizzard|lòng|seafood|fish|saba|mackerel|salmon|eel|lươn|shrimp|prawn|tôm|crab|cua|squid|calamari|mực|octopus|takoyaki|clam|nghêu|oyster|hàu|scallop|sò|cockle|snail|ốc|periwinkle|mollusk|tofu|đậu hũ|đậu phụ|tào phớ|douhua|paneer|egg|trứng|omelette|vegetable|salad|gỏi|nộm|mushroom|nấm|okra|đậu bắp|eggplant|cà tím|spinach|rau muống|chayote|bok choy|cải|cucumber|dưa|corn|bắp|ngô|potato|khoai|peanut|lạc|đậu phộng|soybean|edamame|sunflower seed|pumpkin seed|chestnut|hạt dẻ|cashew|hạt điều|seaweed|rong biển|gim|snack|appetizer|skewer|barbecue|bbq|yakiniku|grill|nướng|fried|chiên|xào|roast|quay|steamed|hấp|boiled|luộc|hot pot|hotpot|shabu|lẩu|tom yum|cháo|cuốn|spring roll|summer roll|dim sum|dumpling|wonton|gyoza|jiaozi|har gow|há cảo|sủi cảo|sushi|gimbap|kimbap|tteok|kimchi|curry|cà ri|mapo|kung pao|kho quẹt|dessert|sweet|chè|tangyuan|cake|pastry|tart|profiterole|choux|cheesecake|sponge cake|pudding|custard|flan|crème caramel|yogurt|sữa chua|ice cream|kem|popsicle|frappuccino|milkshake|fruit|trái cây|banana|chuối|orange|cam|mandarin|quýt|citrus|guava|ổi|watermelon|dưa hấu|pitaya|dragon fruit|thanh long|longan|nhãn|mango|xoài|rambutan|chôm chôm|apple|táo|lychee|vải|pineapple|dứa|jackfruit|mít|melon|cantaloupe|dưa lưới|pomelo|grapefruit|bưởi|papaya|đu đủ|sapodilla|sapoche|mangosteen|măng cụt|grape|nho|durian|sầu riêng|spondias|ambarella|cóc|chrysophyllum|star apple|vú sữa|syzygium|wax apple|annona|sugar apple|mãng cầu|soursop|manilkara|beverage|drink|đồ uống|water|nước|milk|sữa|soy milk|tea|trà|matcha|hojicha|oolong|boba|bubble tea|coffee|cà phê|bạc xỉu|espresso|latte|cappuccino|americano|cold brew|cocoa|cacao|chocolate|juice|nước ép|sugarcane|nước mía|coconut|dừa|smoothie|sinh tố|lassi|lemonade|chanh|kumquat|tắc|soda|mocktail|herbal|pennywort|rau má|umeshu|ẩm thực|món ăn/i;

/**
 * Từ điển ánh xạ chính xác các truy vấn ngắn gọn (2-4 từ) cho từng món trong 365 món ăn
 */
const DISH_QUERY_MAP: Record<string, { viWiki?: string[]; enWiki?: string[]; commons: string[] }> = {
  // === 001 - 060 ===
  'Bánh mì': { viWiki: ['Bánh mì Việt Nam'], enWiki: ['Bánh mì'], commons: ['Bánh mì thịt', 'Vietnamese banh mi', 'Banh mi sandwich'] },
  'Bánh mì chay': { commons: ['Vegetarian banh mi', 'Tofu banh mi', 'Banh mi sandwich Vietnam'] },
  'Cơm chay': { commons: ['Cơm chay', 'Vietnamese vegetarian rice', 'Tofu vegetable rice plate'] },
  'Xôi mặn': { viWiki: ['Xôi'], commons: ['Xôi mặn', 'Xôi thập cẩm', 'Vietnamese sticky rice savory'] },
  'Gỏi cuốn': { viWiki: ['Gỏi cuốn'], commons: ['Gỏi cuốn', 'Vietnamese spring rolls', 'Summer roll shrimp'] },
  'Bánh cuốn': { viWiki: ['Bánh cuốn'], commons: ['Bánh cuốn', 'Banh cuon Vietnam'] },
  'Bún chay': { commons: ['Vegetarian rice vermicelli', 'Tofu rice noodle Vietnam', 'Vietnamese vegetarian noodles'] },
  'Gỏi cuốn chay': { commons: ['Gỏi cuốn chay', 'Vegetarian summer rolls', 'Tofu fresh spring rolls'] },
  'Bún thịt nướng': { viWiki: ['Bún thịt nướng'], commons: ['Bún thịt nướng', 'Bun thit nuong'] },
  'Cháo lòng': { viWiki: ['Cháo lòng'], commons: ['Cháo lòng', 'Pork offal congee'] },
  'Cháo sườn': { commons: ['Pork congee bowl', 'Chinese pork porridge youtiao', 'Rice congee pork'] },
  'Tteokbokki': { viWiki: ['Tteok-bokki'], enWiki: ['Tteokbokki'], commons: ['Tteokbokki', 'Spicy Korean rice cakes'] },
  'Cơm bình dân': { viWiki: ['Cơm bình dân'], commons: ['Cơm bình dân', 'Vietnamese rice meal', 'Com dia Vietnam'] },
  'Mì nấm chay': { commons: ['Mushroom noodle soup', 'Vegetarian mushroom noodles', 'Shiitake noodle soup'] },
  'Cơm gà Hội An': { viWiki: ['Cơm gà Hội An'], commons: ['Cơm gà Hội An', 'Hoi An chicken rice', 'Com ga Hoi An'] },
  'Bánh đa cua': { viWiki: ['Bánh đa cua'], commons: ['Bánh đa cua', 'Banh da cua'] },
  'Bánh mì chảo': { commons: ['Bánh mì chảo', 'Banh mi chao', 'Skillet eggs pate bread'] },
  'Bún riêu': { viWiki: ['Bún riêu cua'], enWiki: ['Bún riêu'], commons: ['Bún riêu', 'Bun rieu cua'] },
  'Cháo gà': { commons: ['Cháo gà', 'Chicken congee', 'Chicken rice porridge'] },
  'Bún bò Huế': { viWiki: ['Bún bò Huế'], commons: ['Bún bò Huế', 'Bun bo Hue'] },
  'Bún chả': { viWiki: ['Bún chả'], commons: ['Bún chả', 'Bun cha Hanoi'] },
  'Mì Quảng': { viWiki: ['Mì Quảng'], commons: ['Mì Quảng', 'Mi Quang'] },
  'Cháo thịt nạc trứng bắc thảo': { commons: ['Century egg pork congee', 'Century egg congee', 'Preserved egg porridge'] },
  'Bánh xèo': { viWiki: ['Bánh xèo'], commons: ['Bánh xèo', 'Banh xeo'] },
  'Bánh hỏi heo quay': { viWiki: ['Bánh hỏi'], commons: ['Bánh hỏi', 'Banh hoi pork'] },
  'Cơm rang dưa bò': { commons: ['Cơm chiên bò', 'Vietnamese fried rice beef', 'Beef fried rice'] },
  'Nui xào bò': { commons: ['Nui xào bò', 'Stir fried macaroni beef', 'Macaroni stir fry'] },
  'Bún đậu mắm tôm': { viWiki: ['Bún đậu mắm tôm'], commons: ['Bún đậu mắm tôm', 'Bun dau mam tom'] },
  'Miến gà': { commons: ['Miến gà', 'Chicken glass noodle soup', 'Cellophane noodle soup'] },
  'Cháo vịt': { commons: ['Cháo vịt', 'Duck congee', 'Duck porridge'] },
  'Nem nướng': { viWiki: ['Nem nướng'], commons: ['Nem nướng', 'Nem nuong'] },
  'Bún cá': { commons: ['Bún cá', 'Vietnamese fish noodle soup', 'Fish vermicelli soup'] },
  'Cơm xá xíu': { commons: ['Char siu rice', 'BBQ pork rice'] },
  'Miến xào': { enWiki: ['Japchae'], commons: ['Miến xào', 'Stir fried glass noodles', 'Japchae'] },
  'Bánh canh giò heo': { viWiki: ['Bánh canh'], commons: ['Bánh canh', 'Banh canh soup'] },
  'Kimbap': { viWiki: ['Gimbap'], enWiki: ['Gimbap'], commons: ['Gimbap', 'Kimbap'] },
  'Phở gà': { commons: ['Phở gà', 'Pho ga', 'Vietnamese chicken pho'] },
  'Hủ tiếu': { viWiki: ['Hủ tiếu'], commons: ['Hủ tiếu', 'Hu tieu Nam Vang'] },
  'Mì xào bò': { commons: ['Beef chow mein', 'Stir fried beef noodles', 'Mì xào bò'] },
  'Mì hoành thánh': { enWiki: ['Wonton noodles'], commons: ['Wonton noodle soup', 'Mì hoành thánh'] },
  'Mì tương đen': { viWiki: ['Jajangmyeon'], enWiki: ['Jajangmyeon'], commons: ['Jajangmyeon'] },
  'Mì Tom Yum': { commons: ['Tom yum noodle soup', 'Tom yum noodles'] },
  'Mì trộn Hàn Quốc': { enWiki: ['Bibim-guksu'], commons: ['Bibim guksu', 'Bibimguksu'] },
  'Bún mọc': { viWiki: ['Bún mọc'], commons: ['Bún mọc', 'Bun moc'] },
  'Bún măng vịt': { commons: ['Bún măng vịt', 'Duck vermicelli soup', 'Duck noodle soup Vietnam'] },
  'Cơm gà xối mỡ': { commons: ['Cơm gà xối mỡ', 'Crispy chicken rice', 'Fried chicken with rice'] },
  'Bibimbap': { viWiki: ['Bibimbap'], enWiki: ['Bibimbap'], commons: ['Bibimbap'] },
  'Gà rán': { enWiki: ['Fried chicken'], commons: ['Crispy fried chicken', 'Korean fried chicken'] },
  'Burger bò': { enWiki: ['Hamburger'], commons: ['Beef hamburger', 'Burger bun beef'] },
  'Miến lươn': { commons: ['Miến lươn', 'Mien luon', 'Glass noodle soup Vietnam'] },
  'Cơm chiên kimchi': { enWiki: ['Kimchi-bokkeumbap'], commons: ['Kimchi bokkeumbap', 'Kimchi fried rice'] },
  'Bánh canh cua': { commons: ['Bánh canh cua', 'Banh canh cua'] },
  'Mì xá xíu': { commons: ['Wanton mee char siu', 'Char siu noodles', 'Roast pork noodles'] },
  'Bò kho bánh mì': { viWiki: ['Bò kho'], commons: ['Bò kho', 'Bo kho beef stew'] },
  'Bún mắm': { viWiki: ['Bún mắm'], commons: ['Bún mắm', 'Bun mam'] },
  'Phở bò': { viWiki: ['Phở'], commons: ['Phở bò', 'Pho bo'] },
  'Cơm tấm': { viWiki: ['Cơm tấm'], commons: ['Cơm tấm', 'Com tam'] },
  'Canh đậu hũ non kèm cơm': { enWiki: ['Sundubu-jjigae'], commons: ['Sundubu jjigae'] },
  'Canh kimchi kèm cơm': { enWiki: ['Kimchi-jjigae'], commons: ['Kimchi jjigae'] },
  'Bún bò Nam Bộ': { commons: ['Bún bò Nam Bộ', 'Bun bo Nam Bo'] },

  // === 061 - 149 ===
  'Phở cuốn': { viWiki: ['Phở cuốn'], commons: ['Phở cuốn', 'Pho cuon'] },
  'Cơm cuộn trứng Omurice': { enWiki: ['Omurice'], commons: ['Omurice'] },
  'Mì cay Hàn Quốc': { commons: ['Shin ramyun bowl', 'Korean spicy ramyun', 'Spicy ramen bowl'] },
  'Cơm gà Hải Nam': { viWiki: ['Cơm gà Hải Nam'], enWiki: ['Hainanese chicken rice'], commons: ['Hainanese chicken rice'] },
  'Cơm vịt quay': { commons: ['Roast duck rice', 'Cantonese duck rice'] },
  'Bò né': { commons: ['Bò né', 'Vietnamese sizzling steak egg', 'Steak and eggs skillet'] },
  'Pad Thai': { viWiki: ['Pad Thái'], enWiki: ['Pad thai'], commons: ['Pad Thai'] },
  'Cơm heo xào gừng Shogayaki': { enWiki: ['Pork shogayaki'], commons: ['Shogayaki', 'Ginger pork Japan'] },
  'Mì Ý bò bằm': { enWiki: ['Spaghetti bolognese'], commons: ['Spaghetti bolognese'] },
  'Sandwich': { enWiki: ['Club sandwich'], commons: ['Club sandwich'] },
  'Mì xào giòn': { commons: ['Crispy fried noodles seafood', 'Pan fried crispy noodles', 'Chow mein crispy'] },
  'Cơm đậu hũ Mapo': { enWiki: ['Mapo tofu'], commons: ['Mapo tofu'] },
  'Bánh cuộn gà': { commons: ['Chicken wrap tortilla', 'Grilled chicken wrap'] },
  'Bò lúc lắc': { viWiki: ['Bò lúc lắc'], commons: ['Bò lúc lắc', 'Bo luc lac', 'Shaking beef'] },
  'Udon': { enWiki: ['Udon'], commons: ['Udon soup', 'Kake udon'] },
  'Mì bò Đài Loan': { enWiki: ['Taiwanese beef noodle soup'], commons: ['Taiwanese beef noodle soup'] },
  'Cơm niêu Singapore': { enWiki: ['Claypot rice'], commons: ['Claypot chicken rice'] },
  'Cơm chiên hải sản': { commons: ['Seafood fried rice', 'Shrimp fried rice'] },
  'Salad ức gà': { commons: ['Grilled chicken salad', 'Chicken Caesar salad'] },
  'Cơm gà teriyaki': { commons: ['Chicken teriyaki rice', 'Teriyaki chicken donburi'] },
  'Cơm cà ri Nhật': { enWiki: ['Japanese curry'], commons: ['Japanese curry rice', 'Kare raisu'] },
  'Bánh xèo Nhật': { enWiki: ['Okonomiyaki'], commons: ['Okonomiyaki'] },
  'Cơm bò gyudon': { enWiki: ['Gyūdon'], commons: ['Gyudon'] },
  'Mì lạnh Hàn Quốc': { enWiki: ['Naengmyeon'], commons: ['Naengmyeon'] },
  'Cơm heo chiên xù': { enWiki: ['Katsudon'], commons: ['Katsudon', 'Tonkatsu rice'] },
  'Cơm gà Kung Pao': { enWiki: ['Kung Pao chicken'], commons: ['Kung Pao chicken'] },
  'Mì vịt tiềm': { commons: ['Mì vịt tiềm', 'Duck noodle soup Chinese', 'Braised duck noodles'] },
  'Pizza': { enWiki: ['Pizza Margherita'], commons: ['Pizza Margherita'] },
  'Cơm trà cá hồi Ochazuke': { enWiki: ['Chazuke'], commons: ['Ochazuke', 'Chazuke'] },
  'Cơm heo xào cay Jeyuk': { commons: ['Jeyuk-bokkeum', 'Jeyuk bokkeum', 'Korean spicy pork'] },
  'Cơm gà trứng Nhật': { enWiki: ['Oyakodon'], commons: ['Oyakodon'] },
  'Mì soba Nhật': { enWiki: ['Soba'], commons: ['Zaru soba', 'Soba noodles'] },
  'Cơm cà ri Thái': { enWiki: ['Green curry'], commons: ['Thai green curry', 'Green curry rice'] },
  'Salad cá ngừ': { enWiki: ['Salade niçoise'], commons: ['Tuna salad', 'Nicoise salad'] },
  'Salad quinoa đậu gà': { commons: ['Quinoa salad', 'Chickpea salad'] },
  'Masala dosa': { enWiki: ['Masala dosa'], commons: ['Masala dosa'] },
  'Mì Ý sốt kem bacon': { enWiki: ['Carbonara'], commons: ['Spaghetti carbonara', 'Carbonara'] },
  'Ramen': { enWiki: ['Ramen'], commons: ['Tonkotsu ramen', 'Ramen bowl'] },
  'Cơm thịt băm Hambagu': { enWiki: ['Japanese hamburger steak'], commons: ['Hamburg steak Japan', 'Hambagu'] },
  'Gà phô mai Hàn Quốc': { enWiki: ['Dak-galbi'], commons: ['Cheese dakgalbi', 'Dakgalbi'] },
  'Burger bò phô mai & khoai tây': { enWiki: ['Cheeseburger'], commons: ['Cheeseburger fries', 'Cheeseburger'] },
  'Lẩu nấm chay': { commons: ['Mushroom hot pot', 'Vegetarian hot pot'] },
  'Cơm cá saba nướng': { commons: ['Saba shioyaki', 'Grilled mackerel Japan'] },
  'Dimsum': { enWiki: ['Dim sum'], commons: ['Dim sum dumplings', 'Dim sum steamers'] },
  'Lẩu Thái một người': { enWiki: ['Tom yum'], commons: ['Tom yum kung', 'Tom yum soup'] },
  'Cơm tempura': { enWiki: ['Tendon (dish)'], commons: ['Tendon tempura', 'Tempura donburi'] },
  'Quesadilla': { enWiki: ['Quesadilla'], commons: ['Quesadilla'] },
  'Gà nướng kèm khoai tây': { enWiki: ['Roast chicken'], commons: ['Roast chicken potatoes', 'Roast chicken'] },
  'Pizza pepperoni': { enWiki: ['Pepperoni'], commons: ['Pepperoni pizza'] },
  'Mì Kalguksu hải sản': { enWiki: ['Kalguksu'], commons: ['Kalguksu'] },
  'Gà mẹt (nhóm 2-4 người)': { commons: ['Boiled chicken Vietnam', 'Vietnamese chicken platter', 'White cut chicken'] },
  'Sushi cá hồi': { commons: ['Salmon sushi', 'Salmon nigiri'] },
  'Mac & cheese': { enWiki: ['Macaroni and cheese'], commons: ['Macaroni and cheese'] },
  'Taco': { enWiki: ['Taco'], commons: ['Mexican tacos', 'Tacos'] },
  'Cơm biryani': { enWiki: ['Biryani'], commons: ['Chicken biryani', 'Biryani'] },
  'Burrito': { enWiki: ['Burrito'], commons: ['Burrito'] },
  'Lẩu gà lá é (nhóm 2-4 người)': { commons: ['Chicken hot pot', 'Vietnamese hot pot chicken'] },
  'Cơm cá hồi teriyaki': { commons: ['Teriyaki salmon', 'Grilled salmon rice'] },
  'Cơm bò nướng Hàn': { enWiki: ['Bulgogi'], commons: ['Bulgogi'] },
  'Lẩu cá (nhóm 2-4 người)': { viWiki: ['Canh chua'], commons: ['Fish hot pot', 'Canh chua ca'] },
  'Mì Dan Dan Tứ Xuyên': { enWiki: ['Dandan noodles'], commons: ['Dan dan noodles', 'Dandan noodles'] },
  'Lasagna bò': { enWiki: ['Lasagna'], commons: ['Lasagna'] },
  'Pizza hải sản': { commons: ['Seafood pizza', 'Shrimp pizza'] },
  'Poke cá hồi': { enWiki: ['Poke (dish)'], commons: ['Salmon poke bowl', 'Poke bowl'] },
  'Mì Ý hải sản': { commons: ['Seafood pasta', 'Spaghetti scoglio', 'Seafood linguine'] },
  'Lẩu bò cá nhân': { commons: ['Shabu shabu beef', 'Beef hot pot'] },
  'Lẩu bò ăn nhóm': { commons: ['Chinese beef hot pot', 'Sliced beef hot pot'] },
  'Chole bhature': { enWiki: ['Chole bhature'], commons: ['Chole bhature'] },
  'Mì Ý pesto': { enWiki: ['Pesto'], commons: ['Pasta pesto', 'Trofie al pesto'] },
  'Fish & chips': { enWiki: ['Fish and chips'], commons: ['Fish and chips'] },
  'Mì Ý sốt cà chua & phô mai': { commons: ['Spaghetti pomodoro', 'Spaghetti tomato basil'] },
  'Lẩu riêu cua bắp bò': { commons: ['Vietnamese hot pot', 'Crab hot pot', 'Hot pot beef tofu'] },
  'Cơm lươn Nhật': { enWiki: ['Unadon'], commons: ['Unadon', 'Unagi donburi'] },
  'Lẩu Thái hải sản': { commons: ['Seafood hot pot', 'Thai seafood soup'] },
  'Bò bít tết': { enWiki: ['Beefsteak'], commons: ['Beef steak plate', 'Ribeye steak'] },
  'Cá hồi áp chảo': { commons: ['Pan seared salmon', 'Grilled salmon fillet'] },
  'Palak paneer kèm cơm': { enWiki: ['Palak paneer'], commons: ['Palak paneer'] },
  'Lẩu dê (nhóm 2-4 người)': { commons: ['Lamb hot pot', 'Mutton stew pot', 'Goat stew'] },
  'Gà tandoori kèm naan': { enWiki: ['Tandoori chicken'], commons: ['Tandoori chicken'] },
  'Mì Ý cá hồi': { commons: ['Salmon pasta', 'Pasta al salmone'] },
  'Sườn nướng BBQ': { enWiki: ['Pork ribs'], commons: ['BBQ pork ribs', 'Barbecue ribs'] },
  'Hải sản hấp nướng': { commons: ['Seafood platter grilled', 'Steamed seafood platter'] },
  'Buffet lẩu': { commons: ['Yuan yang hot pot', 'Hot pot table'] },
  'Gà hầm sâm Samgyetang': { enWiki: ['Samgye-tang'], commons: ['Samgyetang'] },
  'Nướng Hàn Quốc': { enWiki: ['Korean barbecue'], commons: ['Korean barbecue', 'Samgyeopsal grill'] },
  'Cơm risotto': { enWiki: ['Risotto'], commons: ['Mushroom risotto', 'Risotto'] },
  'Canh sườn bò Galbitang kèm cơm': { enWiki: ['Galbi-tang'], commons: ['Galbitang'] },
  'Buffet nướng': { commons: ['Barbecue grill meat platter', 'Grilled meat Korean BBQ'] },
  'Nướng Nhật Yakiniku': { enWiki: ['Yakiniku'], commons: ['Yakiniku'] },

  // === 150 - 197 (Món nhậu & Món mặn) ===
  'Lạc rang': { commons: ['Fried peanuts dish', 'Roasted salted peanuts'] },
  'Dưa chuột': { commons: ['Sliced cucumber plate', 'Cucumber salad'] },
  'Nem chua rán': { commons: ['Nem chua rán', 'Fried pork rolls Vietnam', 'Fried spring rolls plate'] },
  'Gỏi xoài khô bò': { commons: ['Green mango salad', 'Vietnamese mango salad'] },
  'Khoai tây chiên': { enWiki: ['French fries'], commons: ['French fries'] },
  'Ngô chiên': { commons: ['Fried sweet corn', 'Crispy corn dish'] },
  'Đậu hũ chiên sả': { commons: ['Fried tofu dish', 'Crispy fried tofu'] },
  'Rau muống xào tỏi': { commons: ['Stir fried water spinach', 'Morning glory stir fry', 'Rau muống xào'] },
  'Đậu bắp nướng': { commons: ['Grilled okra', 'Roasted okra'] },
  'Cà tím nướng mỡ hành': { commons: ['Grilled eggplant Asian', 'Roasted eggplant dish'] },
  'Đậu tẩm hành': { commons: ['Tofu scallions dish', 'Fried tofu green onion'] },
  'Ngọn su su xào tỏi': { commons: ['Stir fried chayote', 'Stir fried greens garlic'] },
  'Nghêu hấp sả': { commons: ['Steamed clams', 'Clams in broth'] },
  'Hàu sữa nướng mỡ hành': { commons: ['Grilled oysters', 'Baked oysters'] },
  'Sò điệp nướng mỡ hành': { commons: ['Grilled scallops shell', 'Baked scallops'] },
  'Ốc móng tay xào rau muống': { commons: ['Razor clams dish', 'Stir fried razor clams'] },
  'Cải thìa xào nấm': { commons: ['Bok choy mushroom', 'Stir fried bok choy'] },
  'Rau củ luộc chấm kho quẹt': { commons: ['Kho quẹt', 'Boiled vegetables dip Vietnam', 'Caramelized pork sauce Vietnam'] },
  'Chân gà sả tắc': { commons: ['Pickled chicken feet', 'Chicken feet salad'] },
  'Nộm xoài tép khô': { enWiki: ['Green papaya salad'], commons: ['Som tum mango salad', 'Thai mango salad'] },
  'Chân gà sốt Thái': { commons: ['Spicy chicken feet', 'Korean spicy chicken feet'] },
  'Tai heo bóp thính': { commons: ['Pig ear salad', 'Sliced pig ear dish'] },
  'Sò huyết xào me': { commons: ['Blood cockles dish', 'Cooked cockles'] },
  'Ốc len xào dừa': { commons: ['Ốc len xào dừa', 'Cooked sea snails coconut', 'Snails dish Vietnam'] },
  'Tôm nướng muối ớt': { commons: ['Grilled shrimp skewers', 'Grilled prawns'] },
  'Lòng gà xào mướp': { commons: ['Stir fried chicken gizzards', 'Stir fried luffa'] },
  'Tóp mỡ xào dưa': { commons: ['Pork cracklings dish', 'Pickled mustard greens pork'] },
  'Dồi sụn nướng': { commons: ['Blood sausage grilled', 'Sundae Korean sausage', 'Vietnamese sausage'] },
  'Mực khô nướng xé': { commons: ['Dried shredded squid', 'Grilled dried squid'] },
  'Lưỡi vịt rang muối': { commons: ['Duck tongues dish', 'Crispy duck dish'] },
  'Sụn gà chiên mắm': { commons: ['Fried chicken cartilage', 'Chicken karaage'] },
  'Gà chiên mắm': { commons: ['Fried chicken wings Vietnamese', 'Fish sauce chicken wings'] },
  'Ba chỉ rang riềng': { commons: ['Crispy pork belly dish', 'Stir fried pork belly'] },
  'Gân bò cháy tỏi': { commons: ['Braised beef tendon', 'Beef tendon dish'] },
  'Sụn gà rang muối': { commons: ['Popcorn chicken crispy', 'Salt pepper chicken bites'] },
  'Ếch xào sả ớt': { commons: ['Stir fried frog legs', 'Frog legs chili dish'] },
  'Vịt cháy tỏi': { commons: ['Cantonese roast duck plate', 'Crispy fried duck'] },
  'Ếch chiên bơ': { enWiki: ['Frog legs'], commons: ['Fried frog legs', 'Cuisses de grenouilles'] },
  'Râu mực chiên mắm': { commons: ['Fried squid tentacles', 'Fried calamari'] },
  'Má đào cháy tỏi': { commons: ['Grilled pork neck Thai', 'Kor moo yang', 'Grilled pork slices'] },
  'Mực trứng chiên lá lốt': { commons: ['Fried baby squid', 'Crispy small squid'] },
  'Ba chỉ nướng riềng mẻ': { commons: ['Grilled pork belly skewers', 'Grilled pork belly slices'] },
  'Lòng xào dưa': { commons: ['Stir fried pork intestines', 'Pork tripe stir fry'] },
  'Bò xào cần': { commons: ['Beef stir fry vegetables', 'Stir fried beef celery'] },
  'Mực hấp gừng sả': { commons: ['Steamed squid lime', 'Steamed squid dish'] },
  'Bò lúc lắc (đĩa nhậu)': { commons: ['Shaking beef cubes', 'Cubed beef stir fry'] },
  'Chim câu quay': { commons: ['Roasted squab dish', 'Crispy roast pigeon'] },
  'Dạ dày cháy tỏi': { commons: ['Pork stomach stir fry', 'Pork tripe dish'] },

  // === 198 - 293 (Trái cây, Bánh dân gian, Chè, Ăn vặt) ===
  'Chuối': { enWiki: ['Banana'], commons: ['Bananas fruit'] },
  'Bắp luộc': { commons: ['Boiled corn on the cob', 'Sweet corn cob'] },
  'Kem chuối': { commons: ['Banana ice cream', 'Banana popsicle'] },
  'Bánh flan': { viWiki: ['Bánh flan'], enWiki: ['Crème caramel'], commons: ['Crème caramel', 'Bánh flan'] },
  'Tào phớ': { viWiki: ['Tào phớ'], enWiki: ['Douhua'], commons: ['Douhua', 'Tofu pudding'] },
  'Bắp nướng mỡ hành': { commons: ['Grilled corn on the cob', 'Elote grilled corn'] },
  'Hạt hướng dương': { enWiki: ['Sunflower seed'], commons: ['Sunflower seeds'] },
  'Đậu phộng rang': { enWiki: ['Peanut'], commons: ['Roasted peanuts'] },
  'Đậu nành rang': { commons: ['Roasted soybeans', 'Soy nuts'] },
  'Chuối chiên': { enWiki: ['Pisang goreng'], commons: ['Pisang goreng', 'Fried banana fritters'] },
  'Bánh bò hấp': { viWiki: ['Bánh bò'], commons: ['Bánh bò', 'Banh bo'] },
  'Bánh tiêu': { viWiki: ['Bánh tiêu'], commons: ['Bánh tiêu', 'Ham chim peng'] },
  'Bánh da lợn': { viWiki: ['Bánh da lợn'], commons: ['Bánh da lợn', 'Banh da lon'] },
  'Bánh chuối hấp': { commons: ['Bánh chuối', 'Steamed banana cake'] },
  'Cam': { enWiki: ['Orange (fruit)'], commons: ['Oranges fruit'] },
  'Cóc': { commons: ['Spondias dulcis fruit', 'Ambarella fruit'] },
  'Hạt bí rang': { enWiki: ['Pepita'], commons: ['Pumpkin seeds'] },
  'Ổi': { enWiki: ['Guava'], commons: ['Guava fruit'] },
  'Dưa hấu': { enWiki: ['Watermelon'], commons: ['Watermelon slices'] },
  'Khoai lang nướng': { enWiki: ['Roasted sweet potato'], commons: ['Roasted sweet potato'] },
  'Rong biển sấy': { enWiki: ['Gim (food)'], commons: ['Korean roasted seaweed', 'Nori sheets'] },
  'Sữa chua nếp cẩm': { commons: ['Black glutinous rice dessert', 'Purple sticky rice yogurt'] },
  'Quýt': { enWiki: ['Mandarin orange'], commons: ['Mandarin oranges'] },
  'Thanh long': { enWiki: ['Pitaya'], commons: ['Dragon fruit'] },
  'Chè đậu đỏ': { enWiki: ['Red bean soup'], commons: ['Red bean soup'] },
  'Chè trôi nước': { viWiki: ['Chè trôi nước'], commons: ['Chè trôi nước', 'Tangyuan soup'] },
  'Bánh bò nướng': { commons: ['Pandan honeycomb cake', 'Banh bo nuong'] },
  'Bánh khoai mì nướng': { enWiki: ['Cassava cake'], commons: ['Cassava cake'] },
  'Chè bưởi': { commons: ['Chè bưởi', 'Vietnamese sweet soup coconut'] },
  'Bánh su kem': { enWiki: ['Profiterole'], commons: ['Cream puffs', 'Profiteroles'] },
  'Chè đậu xanh': { enWiki: ['Mung bean sweet soup'], commons: ['Mung bean soup sweet'] },
  'Bánh đúc lá dứa': { commons: ['Kuih talam pandan', 'Pandan layer cake'] },
  'Bánh cam': { viWiki: ['Bánh cam'], enWiki: ['Jian dui'], commons: ['Jian dui', 'Sesame balls'] },
  'Sữa chua mít': { commons: ['Es campur jackfruit', 'Jackfruit dessert bowl'] },
  'Bánh trứng nướng': { enWiki: ['Egg tart'], commons: ['Egg tarts', 'Pastel de nata'] },
  'Bánh tráng bơ': { commons: ['Rice paper rolls snack Vietnam', 'Vietnamese street snack'] },
  'Xúc xích nướng': { commons: ['Grilled sausages skewers', 'Bratwurst grilled'] },
  'Bánh nậm': { viWiki: ['Bánh nậm'], commons: ['Bánh nậm', 'Banh nam'] },
  'Bánh rán mặn': { commons: ['Bánh rán', 'Fried glutinous rice balls'] },
  'Bánh giò': { viWiki: ['Bánh giò'], commons: ['Bánh giò', 'Banh gio'] },
  'Bánh đúc nóng': { viWiki: ['Bánh đúc'], commons: ['Bánh đúc', 'Banh duc'] },
  'Khoai lang kén': { commons: ['Sweet potato balls fried', 'Fried sweet potato puffs'] },
  'Bánh tráng nướng': { viWiki: ['Bánh tráng nướng'], commons: ['Bánh tráng nướng', 'Banh trang nuong'] },
  'Hạt dẻ rang': { enWiki: ['Roasted chestnuts'], commons: ['Roasted chestnuts'] },
  'Nhãn': { enWiki: ['Longan'], commons: ['Longan fruit'] },
  'Mãng cầu ta': { enWiki: ['Sugar-apple'], commons: ['Sugar apple fruit'] },
  'Xoài chín': { enWiki: ['Mango'], commons: ['Ripe mango fruit'] },
  'Chôm chôm': { enWiki: ['Rambutan'], commons: ['Rambutan fruit'] },
  'Vú sữa': { enWiki: ['Chrysophyllum cainito'], commons: ['Chrysophyllum cainito fruit'] },
  'Táo': { enWiki: ['Apple'], commons: ['Red apple fruit'] },
  'Roi mận miền Nam': { enWiki: ['Syzygium samarangense'], commons: ['Wax apple fruit'] },
  'Chè khoai dẻo': { commons: ['Taro balls dessert', 'Taiwanese taro balls'] },
  'Chè sương sa hạt lựu': { enWiki: ['Tub tim krob'], commons: ['Tub tim krob', 'Cendol dessert'] },
  'Chè ba màu': { enWiki: ['Chè ba màu'], commons: ['Chè ba màu', 'Che ba mau'] },
  'Kem xôi': { enWiki: ['Mango sticky rice'], commons: ['Coconut ice cream sticky rice', 'Mango sticky rice'] },
  'Chè đậu đen': { commons: ['Sweet black bean soup', 'Chè đậu đen'] },
  'Khô gà lá chanh': { commons: ['Pork floss shredded', 'Dried shredded chicken'] },
  'Bắp xào tôm khô': { commons: ['Stir fried corn shrimp', 'Bắp xào'] },
  'Trứng cút lộn xào me': { commons: ['Quail eggs dish', 'Braised quail eggs'] },
  'Cá viên chiên': { enWiki: ['Fish ball'], commons: ['Fried fish balls', 'Curry fish balls'] },
  'Bánh tráng trộn': { viWiki: ['Bánh tráng trộn'], commons: ['Bánh tráng trộn', 'Banh trang tron'] },
  'Khoai tây chiên (ăn vặt)': { commons: ['French fries ketchup', 'Crispy potato fries'] },
  'Bánh tráng cuốn': { commons: ['Vietnamese fresh rolls pork', 'Rice paper rolls Vietnam'] },
  'Bánh khọt': { viWiki: ['Bánh khọt'], commons: ['Bánh khọt', 'Banh khot'] },
  'Mực rim me': { commons: ['Seasoned dried squid', 'Spicy dried squid'] },
  'Bánh gối': { viWiki: ['Bánh gối'], commons: ['Bánh gối', 'Curry puff crispy'] },
  'Vải': { enWiki: ['Lychee'], commons: ['Lychee fruit'] },
  'Thơm dứa': { enWiki: ['Pineapple'], commons: ['Pineapple fruit'] },
  'Mít': { enWiki: ['Jackfruit'], commons: ['Jackfruit bulbs'] },
  'Dưa lưới': { enWiki: ['Cantaloupe'], commons: ['Cantaloupe melon'] },
  'Bưởi': { enWiki: ['Pomelo'], commons: ['Pomelo fruit'] },
  'Chè Thái': { enWiki: ['Es teler'], commons: ['Es teler', 'Halo-halo dessert'] },
  'Kem dừa': { commons: ['Coconut ice cream shell', 'Coconut ice cream'] },
  'Há cảo tôm': { enWiki: ['Har gow'], commons: ['Har gow'] },
  'Bột chiên': { viWiki: ['Bột chiên'], commons: ['Bột chiên', 'Bot chien', 'Fried carrot cake egg'] },
  'Sủi cảo chiên': { enWiki: ['Jiaozi'], commons: ['Pan fried gyoza', 'Potstickers'] },
  'Bánh bột lọc': { viWiki: ['Bánh bột lọc'], commons: ['Bánh bột lọc', 'Banh bot loc'] },
  'Bánh bèo': { viWiki: ['Bánh bèo'], commons: ['Bánh bèo', 'Banh beo'] },
  'Takoyaki': { enWiki: ['Takoyaki'], commons: ['Takoyaki'] },
  'Đu đủ': { enWiki: ['Papaya'], commons: ['Papaya fruit'] },
  'Sapoche': { enWiki: ['Manilkara zapota'], commons: ['Sapodilla fruit'] },
  'Măng cụt': { enWiki: ['Mangosteen'], commons: ['Mangosteen fruit'] },
  'Nho': { commons: ['Table grapes fruit', 'Red grapes bunch'] },
  'Bông lan trứng muối': { commons: ['Pork floss cake', 'Sponge cake bakery'] },
  'Ốc luộc': { commons: ['Boiled sea snails', 'Periwinkle snails dish'] },
  'Nem chua rán (ăn vặt)': { commons: ['Breaded fried sticks snack', 'Mozzarella sticks fried'] },
  'Trái cây dầm': { enWiki: ['Fruit salad'], commons: ['Tropical fruit salad', 'Fruit salad bowl'] },
  'Hạt điều rang': { enWiki: ['Cashew'], commons: ['Cashew nuts'] },
  'Khô bò sợi': { enWiki: ['Beef jerky'], commons: ['Beef jerky'] },
  'Ốc xào dừa': { commons: ['Snails in coconut', 'Escargot dish'] },
  'Sò điệp nướng mỡ hành (ăn vặt)': { commons: ['Scallops on half shell', 'Seared scallops'] },
  'Phô mai que': { enWiki: ['Mozzarella sticks'], commons: ['Mozzarella sticks'] },
  'Sầu riêng': { enWiki: ['Durian'], commons: ['Durian fruit'] },
  'Bánh cheesecake': { enWiki: ['Cheesecake'], commons: ['Cheesecake slice'] },
  'Chân gà sả tắc (ăn vặt)': { commons: ['Chicken feet dim sum', 'Braised chicken feet'] },
  'Chân gà nướng': { commons: ['Grilled chicken feet', 'BBQ chicken skewers'] },

  // === 294 - 365 (Đồ uống) ===
  'Nước lọc đóng chai': { enWiki: ['Bottled water'], commons: ['Bottled water plastic', 'Mineral water glass'] },
  'Sữa đậu nành': { enWiki: ['Soy milk'], commons: ['Soy milk glass'] },
  'Trà xanh': { enWiki: ['Green tea'], commons: ['Green tea cup'] },
  'Hồng trà': { enWiki: ['Black tea'], commons: ['Black tea cup', 'Iced black tea'] },
  'Trà chanh': { enWiki: ['Iced tea'], commons: ['Iced lemon tea'] },
  'Trà tắc': { commons: ['Calamansi juice iced', 'Kumquat tea'] },
  'Nước chanh': { enWiki: ['Lemonade'], commons: ['Lemonade glass'] },
  'Nước mía': { viWiki: ['Nước mía'], enWiki: ['Sugarcane juice'], commons: ['Sugarcane juice'] },
  'Nước sâm': { enWiki: ['Chinese herb tea'], commons: ['Herbal tea glass'] },
  'Sâm bí đao': { commons: ['Winter melon tea', 'Iced tea Taiwan'] },
  'Nước rau má': { commons: ['Pennywort juice', 'Green vegetable juice glass'] },
  'Nước chanh muối': { viWiki: ['Chanh muối'], commons: ['Chanh muối', 'Salted lime drink'] },
  'Cà phê đen đá': { commons: ['Vietnamese iced black coffee', 'Iced black coffee'] },
  'Trà ô long': { enWiki: ['Oolong'], commons: ['Oolong tea'] },
  'Rau má đậu xanh': { commons: ['Green smoothie glass', 'Matcha iced drink'] },
  'Nước dừa': { enWiki: ['Coconut water'], commons: ['Young coconut drink', 'Coconut water'] },
  'Sữa hạt sen mè đen': { enWiki: ['Black sesame soup'], commons: ['Black sesame soup', 'Black sesame latte'] },
  'Sữa đậu xanh cốt dừa': { commons: ['Coconut milk glass', 'Almond milk glass'] },
  'Nước sấu': { commons: ['Iced plum drink', 'Sour plum tea'] },
  'Sữa chua đá': { enWiki: ['Lassi'], commons: ['Sweet lassi yogurt', 'Yogurt drink glass'] },
  'Nước mơ': { enWiki: ['Umeshu'], commons: ['Umeshu glass', 'Apricot juice'] },
  'Nước chanh dây': { commons: ['Passion fruit juice', 'Maracuja juice'] },
  'Cà phê muối': { commons: ['Salted cream coffee', 'Vietnamese iced coffee cream', 'Einspanner coffee'] },
  'Bạc xỉu': { commons: ['Vietnamese white coffee', 'Layered latte glass'] },
  'Cà phê sữa đá': { viWiki: ['Cà phê sữa đá'], commons: ['Cà phê sữa đá', 'Vietnamese iced coffee'] },
  'Trà sữa Thái': { enWiki: ['Thai tea'], commons: ['Thai iced tea'] },
  'Cacao sữa': { enWiki: ['Chocolate milk'], commons: ['Chocolate milk glass'] },
  'Trà vải': { commons: ['Lychee iced tea', 'Fruit iced tea'] },
  'Sinh tố dưa gang': { commons: ['Melon smoothie', 'Honeydew smoothie'] },
  'Nước ép dứa': { enWiki: ['Pineapple juice'], commons: ['Pineapple juice'] },
  'Nước ép ổi': { commons: ['Guava juice'] },
  'Nước ép cam': { enWiki: ['Orange juice'], commons: ['Orange juice glass'] },
  'Nước ép dưa hấu': { commons: ['Watermelon juice'] },
  'Nước ép cà rốt': { enWiki: ['Carrot juice'], commons: ['Carrot juice'] },
  'Nước ép cóc': { commons: ['Kedondong juice', 'Green apple juice'] },
  'Soda việt quất': { commons: ['Blueberry soda', 'Berry mocktail'] },
  'Soda chanh': { commons: ['Lime soda', 'Virgin mojito'] },
  'Soda dâu': { commons: ['Strawberry soda', 'Strawberry mocktail'] },
  'Espresso': { enWiki: ['Espresso'], commons: ['Espresso cup'] },
  'Trà sữa khoai môn': { commons: ['Taro milk tea', 'Taro bubble tea'] },
  'Trà sữa lài': { commons: ['Milk tea glass', 'Taiwanese milk tea'] },
  'Trà sữa trà xanh': { commons: ['Matcha bubble tea', 'Green tea latte iced'] },
  'Trà sữa ô long': { commons: ['Pearl milk tea', 'Boba milk tea'] },
  'Trà sữa trân châu': { viWiki: ['Trà sữa trân châu'], enWiki: ['Bubble tea'], commons: ['Bubble tea'] },
  'Trà đào cam sả': { commons: ['Peach iced tea', 'Iced peach tea'] },
  'Trà nhãn sen': { commons: ['Longan tea', 'Chinese sweet tea'] },
  'Trà mãng cầu': { commons: ['Citrus iced tea', 'Lemon fruit tea'] },
  'Trà xoài': { commons: ['Mango iced tea'] },
  'Sinh tố chuối': { commons: ['Banana smoothie', 'Banana milkshake'] },
  'Sinh tố bơ': { commons: ['Avocado smoothie', 'Avocado milkshake'] },
  'Sinh tố xoài': { enWiki: ['Mango lassi'], commons: ['Mango smoothie'] },
  'Sinh tố mãng cầu': { commons: ['Soursop juice', 'Coconut smoothie'] },
  'Sinh tố sapoche': { commons: ['Chikoo milkshake', 'Caramel milkshake'] },
  'Nước ép táo': { enWiki: ['Apple juice'], commons: ['Apple juice'] },
  'Nước ép bưởi': { enWiki: ['Grapefruit juice'], commons: ['Grapefruit juice'] },
  'Sữa chua chanh dây': { commons: ['Yogurt parfait fruit', 'Passion fruit dessert'] },
  'Sữa chua việt quất': { commons: ['Blueberry yogurt', 'Berry parfait'] },
  'Sữa tươi trân châu đường đen': { commons: ['Brown sugar bubble tea', 'Brown sugar boba'] },
  'Cà phê trứng': { viWiki: ['Cà phê trứng'], enWiki: ['Egg coffee'], commons: ['Egg coffee', 'Cà phê trứng'] },
  'Americano': { enWiki: ['Caffè Americano'], commons: ['Iced Americano', 'Caffe Americano'] },
  'Matcha latte': { commons: ['Matcha latte', 'Iced matcha latte'] },
  'Cacao kem muối': { enWiki: ['Hot chocolate'], commons: ['Hot chocolate whipped cream', 'Iced mocha'] },
  'Sinh tố dâu': { commons: ['Strawberry smoothie', 'Strawberry milkshake'] },
  'Cà phê ủ lạnh': { enWiki: ['Cold brew coffee'], commons: ['Cold brew coffee'] },
  'Cà phê cốt dừa': { commons: ['Coconut coffee Vietnam', 'Iced blended coffee'] },
  'Matcha latte dâu': { commons: ['Strawberry matcha latte', 'Layered iced latte'] },
  'Hojicha latte': { commons: ['Hojicha latte', 'Roasted green tea latte'] },
  'Bánh quy kem đá xay': { commons: ['Oreo milkshake', 'Cookies and cream milkshake'] },
  'Matcha đá xay': { commons: ['Matcha frappuccino', 'Green tea frappuccino'] },
  'Sô cô la đá xay': { commons: ['Chocolate frappuccino', 'Mocha frappuccino'] },
  'Cappuccino': { enWiki: ['Cappuccino'], commons: ['Cappuccino'] },
  'Latte': { enWiki: ['Latte'], commons: ['Caffe latte', 'Latte art'] },
};

interface CandidateImage {
  url: string;
  fileKey: string;
  source: string;
}

function extractCanonicalFileKey(urlOrTitle: string): string {
  const clean = urlOrTitle.split('?')[0];
  const parts = clean.split('/');
  let last = decodeURIComponent(parts[parts.length - 1] || '');
  last = last.replace(/^file:/i, '').replace(/^\d+px-/, '');
  return last.toLowerCase().trim();
}

function passesSafetyAndFoodFilter(fileKey: string, categoryTitles: string[]): boolean {
  const combined = `${fileKey} ${categoryTitles.join(' ')}`;
  for (const rx of BANNED_PATTERNS) {
    if (rx.test(fileKey) || rx.test(combined)) return false;
  }
  if (!/\.(jpe?g|png|webp)$/i.test(fileKey)) return false;
  return FOOD_SIGNAL_REGEX.test(combined);
}

function cleanWikiThumbUrl(rawUrl: string): string {
  return rawUrl.split('?')[0];
}

async function fetchJson(url: string): Promise<any> {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': API_UA, Accept: 'application/json' },
      });
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch {
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  return null;
}

async function verifyImageHttp200(url: string): Promise<boolean> {
  // Nếu là upload.wikimedia.org gốc (không qua thumb), giãn nhẹ nhịp để không chạm ngưỡng burst
  if (url.includes('upload.wikimedia.org')) {
    await new Promise((r) => setTimeout(r, 180));
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': BROWSER_UA,
          Range: 'bytes=0-1023',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      try {
        await res.body?.cancel();
      } catch {}

      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 2500 * (attempt + 1)));
        continue;
      }

      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if ((res.status === 200 || res.status === 206) && ct.startsWith('image/') && !ct.includes('svg')) {
        return true;
      }
      return false;
    } catch {
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  return false;
}

async function queryWikiExactTitles(lang: 'vi' | 'en', titles: string[]): Promise<CandidateImage[]> {
  if (!titles.length) return [];
  const apiUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
    titles.join('|')
  )}&prop=pageimages|categories&cllimit=20&piprop=thumbnail|name|original&pithumbsize=800&redirects=1&format=json`;
  const data = await fetchJson(apiUrl);
  const pages = Object.values(data?.query?.pages || {}) as any[];
  const out: CandidateImage[] = [];
  for (const p of pages) {
    const raw = p?.thumbnail?.source || p?.original?.source;
    if (!raw) continue;
    const url = cleanWikiThumbUrl(raw);
    const fileKey = extractCanonicalFileKey(url);
    const cats = ((p.categories || []) as any[]).map((c) => String(c.title || ''));
    if (!passesSafetyAndFoodFilter(fileKey, [p.title || '', ...cats])) continue;
    out.push({ url, fileKey, source: `${lang}.wiki:${p.title}` });
  }
  return out;
}

async function queryWikiGeneratorSearch(lang: 'vi' | 'en', searchTerm: string): Promise<CandidateImage[]> {
  const apiUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
    searchTerm
  )}&gsrlimit=6&prop=pageimages|categories&cllimit=20&piprop=thumbnail|name|original&pithumbsize=800&format=json`;
  const data = await fetchJson(apiUrl);
  const pages = Object.values(data?.query?.pages || {}) as any[];
  pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  const out: CandidateImage[] = [];
  for (const p of pages) {
    const raw = p?.thumbnail?.source || p?.original?.source;
    if (!raw) continue;
    const url = cleanWikiThumbUrl(raw);
    const fileKey = extractCanonicalFileKey(url);
    const cats = ((p.categories || []) as any[]).map((c) => String(c.title || ''));
    if (!passesSafetyAndFoodFilter(fileKey, [p.title || '', ...cats])) continue;
    out.push({ url, fileKey, source: `${lang}.search:${p.title}` });
  }
  return out;
}

async function queryCommonsSearch(searchTerm: string, limit = 18): Promise<CandidateImage[]> {
  const q = `${searchTerm} filetype:bitmap`;
  const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
    q
  )}&gsrlimit=${limit}&prop=imageinfo|categories&cllimit=25&iiprop=url|mime|size&iiurlwidth=800&format=json`;
  const data = await fetchJson(apiUrl);
  const pages = Object.values(data?.query?.pages || {}) as any[];
  pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  const out: CandidateImage[] = [];

  for (const p of pages) {
    const ii = p?.imageinfo?.[0];
    if (!ii) continue;
    const mime = String(ii.mime || '').toLowerCase();
    if (!mime.includes('jpeg') && !mime.includes('png') && !mime.includes('webp')) continue;
    const w = Number(ii.width || 0);
    const h = Number(ii.height || 0);
    if (w < 400 || h < 280) continue;
    const ratio = w / h;
    if (ratio < 0.5 || ratio > 2.4) continue;

    // Ưu tiên thumburl (thumb.wikimedia.org CDN) để tải siêu nhanh, không dính rate-limit
    const raw = ii.thumburl || ii.url;
    if (!raw) continue;
    const url = cleanWikiThumbUrl(raw);
    const fileKey = extractCanonicalFileKey(p.title || url);
    const cats = ((p.categories || []) as any[]).map((c) => String(c.title || ''));

    if (!passesSafetyAndFoodFilter(fileKey, cats)) continue;

    out.push({
      url,
      fileKey,
      source: `commons:${p.title}`,
    });
  }

  // Ưu tiên ảnh thumb.wikimedia.org + đuôi .jpg/.jpeg chụp thực tế
  out.sort((a, b) => {
    const aThumb = a.url.includes('thumb.wikimedia.org') ? 0 : 1;
    const bThumb = b.url.includes('thumb.wikimedia.org') ? 0 : 1;
    if (aThumb !== bThumb) return aThumb - bThumb;
    const aJpg = /\.jpe?g$/i.test(a.fileKey) ? 0 : 1;
    const bJpg = /\.jpe?g$/i.test(b.fileKey) ? 0 : 1;
    return aJpg - bJpg;
  });

  return out;
}

function deriveBaseDishName(name: string): string {
  return name
    .replace(/\(.*?\)/g, '')
    .replace(
      /\b(chay|ăn vặt|đĩa nhậu|nhóm 2-4 người|một người|cá nhân|ăn nhóm|kèm cơm|kèm khoai tây|kèm naan)\b/gi,
      ''
    )
    .trim();
}

const SUBCATEGORY_FALLBACK_QUERY: Record<string, string> = {
  'Bánh mì & cuốn': 'Vietnamese spring rolls sandwich',
  'Cơm & xôi': 'Vietnamese rice dish plate',
  'Bún, phở & mì': 'Vietnamese noodle soup bowl',
  'Lẩu & cháo': 'Asian hot pot soup',
  'Nướng & chiên': 'Grilled meat Asian dish',
  'Pizza & pasta': 'Italian pasta dish',
  'Salad & món nhẹ': 'Fresh salad dish bowl',
  'Rau, đậu & lạc': 'Vietnamese stir fried vegetables',
  'Món chiên': 'Asian crispy fried snack',
  'Thịt & hải sản': 'Vietnamese seafood meat dish',
  'Trái cây & Ăn nhẹ': 'Tropical fruits plate',
  'Món ngọt': 'Vietnamese sweet dessert che',
  'Món mặn': 'Vietnamese street food snack',
  'Cà phê': 'Vietnamese iced coffee glass',
  'Trà sữa': 'Bubble milk tea cup',
  'Trà & trà trái cây': 'Fruit iced tea glass',
  'Giải khát': 'Asian iced herbal drink',
  'Nước ép': 'Fresh fruit juice glass',
  'Sinh tố': 'Fruit smoothie glass',
  'Sữa & sữa hạt': 'Milk drink glass',
  'Sữa chua uống': 'Yogurt fruit cup',
  'Soda & nước đóng chai': 'Sparkling fruit soda glass',
  'Matcha & cacao': 'Iced matcha cocoa drink',
  'Đá xay': 'Blended frappuccino drink',
};

async function findExactImageForFood(
  food: { id: string; name: string; subCategory: string },
  usedUrls: Set<string>,
  usedFileKeys: Set<string>
): Promise<{ url: string; source: string; fileKey: string }> {
  const entry = DISH_QUERY_MAP[food.name];

  // 1. Wikipedia tiếng Việt & tiếng Anh theo tiêu đề bài viết chính xác
  const wikiCandidates: CandidateImage[] = [];
  if (entry?.viWiki?.length) {
    wikiCandidates.push(...(await queryWikiExactTitles('vi', entry.viWiki)));
  }
  if (entry?.enWiki?.length) {
    wikiCandidates.push(...(await queryWikiExactTitles('en', entry.enWiki)));
  }

  for (const cand of wikiCandidates) {
    if (usedUrls.has(cand.url) || usedFileKeys.has(cand.fileKey)) continue;
    if (await verifyImageHttp200(cand.url)) {
      usedUrls.add(cand.url);
      usedFileKeys.add(cand.fileKey);
      return cand;
    }
  }

  // 2. Wikimedia Commons với danh sách truy vấn ngắn gọn đặc tả đúng món
  const baseName = deriveBaseDishName(food.name);
  const commonsQueries: string[] = [];
  if (entry?.commons?.length) {
    commonsQueries.push(...entry.commons);
  }
  commonsQueries.push(food.name);
  if (baseName && baseName !== food.name) {
    commonsQueries.push(baseName);
    if (DISH_QUERY_MAP[baseName]?.commons) {
      commonsQueries.push(...DISH_QUERY_MAP[baseName].commons);
    }
  }

  const seenQueries = new Set<string>();
  for (const q of commonsQueries) {
    const norm = q.trim().toLowerCase();
    if (!norm || seenQueries.has(norm)) continue;
    seenQueries.add(norm);

    const commonsCandidates = await queryCommonsSearch(q, 20);
    for (const cand of commonsCandidates) {
      if (usedUrls.has(cand.url) || usedFileKeys.has(cand.fileKey)) continue;
      if (await verifyImageHttp200(cand.url)) {
        usedUrls.add(cand.url);
        usedFileKeys.add(cand.fileKey);
        return cand;
      }
    }
  }

  // 3. Wikipedia tiếng Việt tìm kiếm theo tên gốc + món ăn
  const viSearchCands = await queryWikiGeneratorSearch('vi', `${baseName} ẩm thực`);
  for (const cand of viSearchCands) {
    if (usedUrls.has(cand.url) || usedFileKeys.has(cand.fileKey)) continue;
    if (await verifyImageHttp200(cand.url)) {
      usedUrls.add(cand.url);
      usedFileKeys.add(cand.fileKey);
      return { ...cand, source: `FALLBACK_VI:${cand.source}` };
    }
  }

  // 4. Fallback cùng nhóm nhỏ subCategory (nếu biến thể hiếm chưa có ảnh riêng)
  const subQ = SUBCATEGORY_FALLBACK_QUERY[food.subCategory] || 'Vietnamese cuisine dish';
  const fallbackCommons = await queryCommonsSearch(subQ, 35);
  for (const cand of fallbackCommons) {
    if (usedUrls.has(cand.url) || usedFileKeys.has(cand.fileKey)) continue;
    if (await verifyImageHttp200(cand.url)) {
      usedUrls.add(cand.url);
      usedFileKeys.add(cand.fileKey);
      return { ...cand, source: `FALLBACK_SUB:${cand.source}` };
    }
  }

  throw new Error(`Không tìm được ảnh HTTP 200 độc nhất cho món ${food.id}: ${food.name}`);
}

function generatePreviewHtml(
  foods: FoodSeedItem[],
  metaById: Record<string, { source: string; fileKey: string }>
): string {
  const cards = foods
    .map(
      (f) => `
      <div class="card" data-search="${(f.id + ' ' + f.name + ' ' + f.mainGroup + ' ' + f.subCategory).toLowerCase()}">
        <div class="img-wrap">
          <span class="badge">${f.id}</span>
          <span class="group-badge">${f.subCategory}</span>
          <img src="${f.imageUrl}" alt="${f.name}" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentElement.classList.add('img-error')" />
        </div>
        <div class="info">
          <h3>${f.name}</h3>
          <p class="meta">${f.mainGroup} • ${f.price.toLocaleString('vi-VN')}đ ${f.isVegetarian ? '• 🌱 Chay' : ''}</p>
          <p class="file" title="${metaById[f.id]?.source || ''}">${metaById[f.id]?.fileKey || ''}</p>
          <a href="${f.imageUrl}" target="_blank" rel="noopener noreferrer">Mở ảnh gốc ↗</a>
        </div>
      </div>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Xem trước 365 Món Ăn (1-1 Exact Mapping) — Hôm Nay Ăn Gì?</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f8fafc; padding: 24px; }
    header { max-width: 1440px; margin: 0 auto 24px; display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; }
    h1 { font-size: 1.5rem; color: #fbbf24; }
    .stats { font-size: 0.95rem; color: #94a3b8; margin-top: 4px; }
    input[type="search"] { padding: 10px 16px; border-radius: 10px; border: 1px solid #334155; background: #1e293b; color: #fff; width: 340px; font-size: 0.95rem; }
    .grid { max-width: 1440px; margin: 0 auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 16px; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; transition: transform 0.15s ease; }
    .card:hover { transform: translateY(-3px); border-color: #fbbf24; }
    .img-wrap { position: relative; width: 100%; aspect-ratio: 4 / 3; background: #020617; overflow: hidden; }
    .img-wrap img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .img-wrap.img-error { border: 3px solid #ef4444; }
    .img-wrap.img-error::after { content: 'LỖI ẢNH'; position: absolute; inset: 0; display: grid; place-items: center; background: rgba(239,68,68,0.85); font-weight: 700; }
    .badge { position: absolute; top: 8px; left: 8px; background: rgba(15,23,42,0.85); color: #fbbf24; font-size: 0.75rem; font-weight: 700; padding: 3px 8px; border-radius: 6px; }
    .group-badge { position: absolute; bottom: 8px; right: 8px; background: rgba(15,23,42,0.82); color: #e2e8f0; font-size: 0.7rem; padding: 2px 7px; border-radius: 6px; }
    .info { padding: 12px; display: flex; flex-direction: column; gap: 4px; flex: 1; }
    .info h3 { font-size: 1rem; color: #f8fafc; line-height: 1.3; }
    .meta { font-size: 0.8rem; color: #94a3b8; }
    .file { font-size: 0.72rem; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .info a { margin-top: auto; padding-top: 6px; font-size: 0.78rem; color: #38bdf8; text-decoration: none; }
    .info a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>🍜 Kiểm tra trực quan 365 Món Ăn (1-1 Exact Image Mapping)</h1>
      <p class="stats">Tổng cộng: ${foods.length} món • ${new Set(foods.map((x) => x.imageUrl)).size} URL ảnh độc nhất đã xác thực HTTP 200</p>
    </div>
    <input type="search" id="searchBox" placeholder="Tìm tên món, ID (vd: food_005, Bánh cuốn)..." />
  </header>
  <main class="grid" id="foodGrid">
    ${cards}
  </main>
  <script>
    const searchBox = document.getElementById('searchBox');
    const cards = Array.from(document.querySelectorAll('.card'));
    searchBox.addEventListener('input', () => {
      const q = searchBox.value.trim().toLowerCase();
      cards.forEach((c) => {
        c.style.display = !q || c.dataset.search.includes(q) ? '' : 'none';
      });
    });
  </script>
</body>
</html>`;
}

async function loadCurrentFoods(): Promise<FoodSeedItem[]> {
  const dbUrl = process.env.DATABASE_URL || '';
  if (dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://')) {
    try {
      const prisma = new PrismaClient();
      const dbFoods = await prisma.food.findMany({ orderBy: { id: 'asc' } });
      await prisma.$disconnect();
      if (dbFoods.length === 365) {
        console.log('📦 Đã đọc 365 món ăn trực tiếp từ PostgreSQL.');
        return dbFoods.map((f) => ({
          id: f.id,
          name: f.name,
          price: f.price,
          mainGroup: f.mainGroup,
          subCategory: f.subCategory,
          rarity: f.rarity,
          isVegetarian: f.isVegetarian,
          rating: f.rating,
          description: f.description,
          imageUrl: f.imageUrl,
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
      console.warn('⚠️ Không đọc được từ PostgreSQL, chuyển sang đọc từ nguồn seed foods.json:', err);
    }
  }

  const foodsJsonPath = path.resolve(process.cwd(), 'foods.json');
  const raw = JSON.parse(fs.readFileSync(foodsJsonPath, 'utf-8')) as any[];
  console.log(`📦 Đã đọc ${raw.length} món ăn từ ${foodsJsonPath}.`);
  return raw.map((item, idx) => {
    const restaurantName = item.restaurantName ?? item.restaurant?.name ?? 'Quán Ngon Sài Gòn';
    const restaurantAddress = item.restaurantAddress ?? item.restaurant?.address ?? 'TP. Hồ Chí Minh';
    const lat = Number(item.lat ?? item.restaurant?.lat ?? 10.7769);
    const lng = Number(item.lng ?? item.restaurant?.lng ?? 106.7009);
    return {
      id: item.id || `food_${String(idx + 1).padStart(3, '0')}`,
      name: item.name,
      price: Number(item.price) || 0,
      mainGroup: item.mainGroup || 'Bữa chính',
      subCategory: item.subCategory || 'Khác',
      rarity: (item.rarity || 'THƯỜNG').toUpperCase().trim(),
      isVegetarian: Boolean(item.isVegetarian),
      rating: Number(item.rating ?? 4.8),
      description: item.description || '',
      imageUrl: item.imageUrl || '',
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

async function syncToPostgresIfConfigured(foods: FoodSeedItem[]): Promise<boolean> {
  const dbUrl = process.env.DATABASE_URL || '';
  if (!dbUrl.startsWith('postgres://') && !dbUrl.startsWith('postgresql://')) {
    console.log(
      `ℹ️ DATABASE_URL trong .env hiện là "${dbUrl}" (chưa phải postgresql://...). Bộ dữ liệu đã lưu sẵn tại prisma/foods_exact_365.json (autoSeed chỉ nạp khi bảng Food rỗng).`
    );
    return false;
  }

  const forceOverwrite = process.argv.includes('--force-db-overwrite');
  const prisma = new PrismaClient();
  try {
    const existingCount = await prisma.food.count();
    if (existingCount > 0 && !forceOverwrite) {
      console.log(
        `📦 Bảng Food trên PostgreSQL hiện đã có ${existingCount} món ăn — bỏ qua ghi đè (truyền --force-db-overwrite nếu thực sự muốn nạp lại từ đầu).`
      );
      return false;
    }

    if (existingCount > 0 && forceOverwrite) {
      console.log('🗑️ Đang xóa toàn bộ dữ liệu cũ trong bảng Food trên PostgreSQL (--force-db-overwrite)...');
      await prisma.food.deleteMany({});
    }

    const dbPayload = foods.map(({ restaurant: _r, ...rest }) => rest);
    await prisma.food.createMany({ data: dbPayload, skipDuplicates: true });

    const count = await prisma.food.count();
    console.log(`🎉 Đã nạp mới thành công ${count} món ăn vào PostgreSQL!`);
    return true;
  } finally {
    await prisma.$disconnect();
  }
}

const REFINE_INTITLE_OVERRIDES: Record<string, string[]> = {
  food_007: ['intitle:"vermicelli" bowl', 'intitle:"rice vermicelli"', 'intitle:"bún"'],
  food_015: ['intitle:"cơm gà hội an"', 'intitle:"hoi an" chicken rice', 'intitle:"hainanese chicken rice"'],
  food_158: ['intitle:"fried okra"', 'intitle:"roasted okra"', 'intitle:"bhindi masala"'],
  food_180: ['intitle:"nankotsu"', 'intitle:"chicken karaage"'],
  food_233: ['intitle:"bánh tráng trộn"', 'intitle:"banh trang tron"'],
  food_266: ['intitle:"jackfruit" arils', 'intitle:"ripe jackfruit"', 'intitle:"jackfruit" slices'],
  food_329: ['intitle:"italian soda"', 'intitle:"blueberry" drink', 'intitle:"blueberry" lemonade'],
};

async function main() {
  const isRefine = process.argv.includes('--refine');
  const exactPath = path.resolve(process.cwd(), 'prisma/foods_exact_365.json');
  const foods: FoodSeedItem[] =
    isRefine && fs.existsSync(exactPath)
      ? JSON.parse(fs.readFileSync(exactPath, 'utf-8'))
      : await loadCurrentFoods();

  const usedUrls = new Set<string>();
  const usedFileKeys = new Set<string>();
  const metaById: Record<string, { source: string; fileKey: string }> = {};
  const fallbackItems: string[] = [];

  if (isRefine) {
    // Khóa trước 322 URL đã chuẩn để 43 món tinh chỉnh không bị trùng 1-1
    for (const f of foods) {
      if (!REFINE_INTITLE_OVERRIDES[f.id] && f.imageUrl) {
        usedUrls.add(f.imageUrl);
        usedFileKeys.add(extractCanonicalFileKey(f.imageUrl));
        metaById[f.id] = { source: 'verified-1-1', fileKey: extractCanonicalFileKey(f.imageUrl) };
      }
    }
  }

  console.log(
    isRefine
      ? `🔧 Đang tinh chỉnh chính xác intitle cho ${Object.keys(REFINE_INTITLE_OVERRIDES).length} món ngoại lệ...`
      : `🔍 Bắt đầu tìm kiếm & xác thực HTTP 200 ảnh 1-1 cho ${foods.length} món ăn...`
  );

  for (let i = 0; i < foods.length; i++) {
    const food = foods[i];
    if (isRefine && !REFINE_INTITLE_OVERRIDES[food.id]) {
      continue;
    }

    let found: { url: string; source: string; fileKey: string } | null = null;
    const overrideQueries = REFINE_INTITLE_OVERRIDES[food.id];
    if (overrideQueries) {
      for (const oq of overrideQueries) {
        const cands = await queryCommonsSearch(oq, 20);
        for (const cand of cands) {
          if (usedUrls.has(cand.url) || usedFileKeys.has(cand.fileKey)) continue;
          if (await verifyImageHttp200(cand.url)) {
            usedUrls.add(cand.url);
            usedFileKeys.add(cand.fileKey);
            found = cand;
            break;
          }
        }
        if (found) break;
      }
    }

    if (!found) {
      found = await findExactImageForFood(food, usedUrls, usedFileKeys);
    }

    food.imageUrl = found.url;
    metaById[food.id] = { source: found.source, fileKey: found.fileKey };
    if (found.source.startsWith('FALLBACK')) {
      fallbackItems.push(`${food.id} | ${food.name} -> ${found.fileKey} (${found.source})`);
    }
    console.log(
      `[${String(i + 1).padStart(3, '0')}/${foods.length}] ${food.id} | ${food.name} -> ${found.fileKey}`
    );
  }

  const outExactPath = path.resolve(process.cwd(), 'prisma/foods_exact_365.json');
  fs.writeFileSync(outExactPath, JSON.stringify(foods, null, 2), 'utf-8');
  console.log(`\n✅ Đã xuất 365 món ăn (1-1 URL) ra: ${outExactPath}`);

  const rootFoodsPath = path.resolve(process.cwd(), 'foods.json');
  fs.writeFileSync(rootFoodsPath, JSON.stringify(foods, null, 2), 'utf-8');
  console.log(`✅ Đã đồng bộ cập nhật sang: ${rootFoodsPath}`);

  const previewHtmlPath = path.resolve(process.cwd(), 'preview-foods.html');
  fs.writeFileSync(previewHtmlPath, generatePreviewHtml(foods, metaById), 'utf-8');
  console.log(`🖼️ Đã tạo trang xem trước 365 món tại: ${previewHtmlPath}`);

  if (fallbackItems.length > 0) {
    console.log(`\n⚠️ Có ${fallbackItems.length} món dùng fallback:`);
    fallbackItems.forEach((line) => console.log('  - ' + line));
  } else {
    console.log('\n🎯 Tuyệt đối 365/365 món khớp trực tiếp truy vấn món ăn (0 fallback)!');
  }

  console.log('\n=== 10 MÓN ĐẦU TIÊN (food_001 -> food_010) ===');
  for (const f of foods.slice(0, 10)) {
    console.log(`${f.id} | ${f.name} | ${f.imageUrl}`);
  }

  await syncToPostgresIfConfigured(foods);
}

main().catch((err) => {
  console.error('❌ Lỗi trong fetch-exact-food-images:', err);
  process.exit(1);
});
