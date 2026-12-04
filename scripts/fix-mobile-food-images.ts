import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

dotenv.config();

interface FoodItem {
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
  restaurant?: {
    name?: string;
    address?: string;
    lat?: number;
    lng?: number;
  };
}

const MOBILE_OKHTTP_UA = 'okhttp/4.12.0';
const MOBILE_DALVIK_UA = 'Dalvik/2.1.0 (Linux; U; Android 14; Pixel 7 Build/UQ1A.240205.002)';
const ALLOWED_CONTENT_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

const BANNED_URL_OR_TITLE = [
  /wikimedia\.org/i,
  /wikipedia\.org/i,
  /\.svg(\?|$)/i,
  /\.gif(\?|$)/i,
  /\.tiff?(\?|$)/i,
  /photo_unavailable/i,
  /\blogo\b/i,
  /\bicon\b/i,
  /\bmap\b/i,
  /\bflag\b/i,
  /\bsign\b/i,
  /\bmenu\b/i,
  /\bstorefront\b/i,
  /\bportrait\b/i,
  /\bselfie\b/i,
  /\bwedding\b/i,
  /\bperson\b/i,
  /\bcar\b/i,
  /\btruck\b/i,
  /\bchurch\b/i,
  /\bbuilding\b/i,
  /\btoad\b/i,
  /\bamphibian\b/i,
  /\blive frog\b/i,
  /\binsect\b/i,
  /\bdiagram\b/i,
  /\bscreenshot\b/i,
];

const FOOD_RELEVANCE_REGEX =
  /food|dish|meal|cuisine|vietnam|asian|korean|japanese|thai|chinese|indian|italian|mexican|soup|noodle|pho|bun|mien|hu tieu|ramen|udon|soba|pasta|spaghetti|macaroni|lasagna|banh|bread|sandwich|baguette|burger|wrap|pizza|taco|burrito|quesadilla|dosa|naan|rice|com|xoi|sticky rice|fried rice|risotto|biryani|bibimbap|omurice|gyudon|katsudon|oyakodon|unadon|poke|congee|porridge|chao|hot pot|hotpot|shabu|lau|tom yum|stew|curry|pork|beef|steak|chicken|duck|squab|frog|ribs|sausage|nem|cha|bo|ga|vit|seafood|fish|salmon|mackerel|saba|shrimp|prawn|crab|squid|calamari|octopus|takoyaki|clam|oyster|scallop|cockle|snail|escargot|tofu|egg|vegetable|salad|goi|mushroom|okra|eggplant|spinach|morning glory|bok choy|cucumber|corn|potato|fries|peanut|soybean|sunflower|pumpkin seed|chestnut|cashew|seaweed|dim sum|dumpling|wonton|gyoza|sushi|kimbap|gimbap|tteokbokki|kimchi|skewer|grill|bbq|barbecue|yakiniku|fried|roast|dessert|sweet|che|cake|tart|puff|cheesecake|flan|caramel|pudding|yogurt|ice cream|fruit|banana|orange|mandarin|guava|watermelon|dragon fruit|pitaya|longan|mango|rambutan|star apple|apple|wax apple|lychee|pineapple|jackfruit|melon|cantaloupe|pomelo|papaya|sapodilla|mangosteen|grape|durian|ambarella|drink|beverage|water|milk|soy milk|tea|matcha|hojicha|oolong|boba|bubble tea|coffee|ca phe|espresso|americano|cappuccino|latte|cocoa|chocolate|juice|sugarcane|coconut|smoothie|lassi|lemonade|lime|soda|mocktail|frappuccino|milkshake/i;

/**
 * Từ điển truy vấn tiếng Việt không dấu / tiếng Anh ẩm thực chuẩn xác cho từng món trong 365 món
 * giúp tìm đúng món trên Flickr/StockSnap/Unsplash/Pexels qua Openverse
 */
const EXACT_MOBILE_QUERIES: Record<string, string[]> = {
  'Bánh mì': ['banh mi vietnam sandwich', 'vietnamese baguette sandwich'],
  'Bánh mì chay': ['tofu banh mi sandwich', 'vegetarian banh mi'],
  'Cơm chay': ['vietnamese vegetarian rice tofu', 'vegetarian rice plate asian'],
  'Xôi mặn': ['xoi man sticky rice vietnam', 'vietnamese savory sticky rice'],
  'Gỏi cuốn': ['goi cuon vietnamese spring rolls', 'fresh shrimp summer rolls'],
  'Bánh cuốn': ['banh cuon vietnam', 'vietnamese steamed rice rolls'],
  'Bún chay': ['vegetarian rice vermicelli bowl vietnam', 'bun chay tofu'],
  'Gỏi cuốn chay': ['vegetarian fresh spring rolls tofu', 'tofu summer rolls peanut sauce'],
  'Bún thịt nướng': ['bun thit nuong grilled pork vermicelli', 'vietnamese grilled pork noodle bowl'],
  'Cháo lòng': ['chao long vietnam congee', 'pork offal rice porridge'],
  'Cháo sườn': ['pork rib congee youtiao', 'pork rice porridge bowl'],
  'Tteokbokki': ['tteokbokki spicy korean rice cakes'],
  'Cơm bình dân': ['com binh dan vietnam rice plate', 'vietnamese rice meal'],
  'Mì nấm chay': ['mushroom noodle soup bowl', 'shiitake mushroom ramen vegetarian'],
  'Cơm gà Hội An': ['com ga hoi an chicken rice', 'vietnamese turmeric chicken rice'],
  'Bánh đa cua': ['banh da cua crab noodle soup', 'vietnamese crab noodle soup'],
  'Bánh mì chảo': ['banh mi chao skillet egg vietnam', 'sizzling eggs sausage bread breakfast'],
  'Bún riêu': ['bun rieu cua vietnam', 'vietnamese tomato crab noodle soup'],
  'Cháo gà': ['chao ga chicken congee', 'asian chicken rice porridge bowl'],
  'Bún bò Huế': ['bun bo hue spicy beef noodle', 'hue beef noodle soup'],
  'Bún chả': ['bun cha hanoi grilled pork', 'vietnamese bun cha'],
  'Mì Quảng': ['mi quang vietnam noodles', 'quang style turmeric noodles'],
  'Cháo thịt nạc trứng bắc thảo': ['century egg pork congee', 'preserved egg rice porridge'],
  'Bánh xèo': ['banh xeo vietnamese crepe', 'vietnamese sizzling pancake'],
  'Bánh hỏi heo quay': ['banh hoi roast pork vietnam', 'crispy roast pork vermicelli'],
  'Cơm rang dưa bò': ['vietnamese beef fried rice', 'beef fried rice plate'],
  'Nui xào bò': ['stir fried beef macaroni vietnam', 'beef macaroni stir fry'],
  'Bún đậu mắm tôm': ['bun dau mam tom vietnam', 'fried tofu vermicelli platter vietnam'],
  'Miến gà': ['mien ga chicken glass noodle soup', 'cellophane noodle chicken soup'],
  'Cháo vịt': ['duck congee porridge bowl', 'vietnamese duck porridge'],
  'Nem nướng': ['nem nuong vietnamese grilled pork skewers', 'vietnamese grilled sausage rolls'],
  'Bún cá': ['bun ca vietnamese fish noodle soup', 'asian fish rice noodle soup'],
  'Cơm xá xíu': ['char siu pork rice plate', 'cantonese bbq pork rice'],
  'Miến xào': ['japchae stir fried glass noodles', 'mien xao crab glass noodles'],
  'Bánh canh giò heo': ['banh canh gio heo vietnam', 'vietnamese thick noodle pork soup'],
  'Kimbap': ['kimbap gimbap korean rolls'],
  'Phở gà': ['pho ga chicken noodle soup', 'vietnamese chicken pho'],
  'Hủ tiếu': ['hu tieu nam vang noodle soup', 'vietnamese pork shrimp noodle soup'],
  'Mì xào bò': ['beef chow mein stir fried noodles', 'mi xao bo vietnam'],
  'Mì hoành thánh': ['wonton noodle soup bowl', 'mi hoanh thanh'],
  'Mì tương đen': ['jajangmyeon black bean noodles'],
  'Mì Tom Yum': ['tom yum shrimp noodle soup'],
  'Mì trộn Hàn Quốc': ['bibim guksu spicy cold noodles', 'korean spicy mixed noodles'],
  'Bún mọc': ['bun moc pork meatball noodle soup', 'vietnamese pork ball vermicelli'],
  'Bún măng vịt': ['bun mang vit duck noodle soup', 'duck bamboo shoot noodle soup'],
  'Cơm gà xối mỡ': ['com ga xoi mo crispy chicken rice', 'vietnamese fried chicken rice'],
  'Bibimbap': ['bibimbap korean mixed rice bowl'],
  'Gà rán': ['crispy fried chicken wings drumsticks'],
  'Burger bò': ['juicy beef burger lettuce tomato'],
  'Miến lươn': ['mien luon hanoi glass noodle', 'vietnamese crispy eel noodle soup'],
  'Cơm chiên kimchi': ['kimchi fried rice egg korean'],
  'Bánh canh cua': ['banh canh cua crab noodle soup'],
  'Mì xá xíu': ['char siu wonton egg noodles'],
  'Bò kho bánh mì': ['bo kho vietnamese beef stew bread'],
  'Bún mắm': ['bun mam vietnamese seafood noodle soup'],
  'Phở bò': ['pho bo vietnamese beef noodle soup'],
  'Cơm tấm': ['com tam suon bi cha broken rice', 'vietnamese grilled pork chop rice'],
  'Canh đậu hũ non kèm cơm': ['sundubu jjigae soft tofu stew'],
  'Canh kimchi kèm cơm': ['kimchi jjigae korean stew rice'],
  'Bún bò Nam Bộ': ['bun bo nam bo beef noodle salad'],
  'Phở cuốn': ['pho cuon hanoi beef rice rolls', 'vietnamese fresh beef noodle rolls'],
  'Cơm cuộn trứng Omurice': ['omurice japanese omelette rice'],
  'Mì cay Hàn Quốc': ['korean spicy ramyun noodle soup'],
  'Cơm gà Hải Nam': ['hainanese chicken rice plate'],
  'Cơm vịt quay': ['cantonese roast duck rice plate'],
  'Bò né': ['bo ne sizzling vietnamese steak egg', 'steak and sunny side egg skillet'],
  'Pad Thai': ['pad thai shrimp noodles peanuts'],
  'Cơm heo xào gừng Shogayaki': ['pork shogayaki japanese ginger pork rice'],
  'Mì Ý bò bằm': ['spaghetti bolognese meat sauce'],
  'Sandwich': ['club sandwich toasted bread'],
  'Mì xào giòn': ['crispy pan fried noodles seafood'],
  'Cơm đậu hũ Mapo': ['mapo tofu rice sichuan'],
  'Bánh cuộn gà': ['grilled chicken tortilla wrap'],
  'Bò lúc lắc': ['bo luc lac vietnamese shaking beef'],
  'Udon': ['japanese udon noodle soup tempura'],
  'Mì bò Đài Loan': ['taiwanese braised beef noodle soup'],
  'Cơm niêu Singapore': ['claypot chicken rice'],
  'Cơm chiên hải sản': ['seafood shrimp fried rice'],
  'Salad ức gà': ['grilled chicken caesar salad bowl'],
  'Cơm gà teriyaki': ['teriyaki chicken rice bowl'],
  'Cơm cà ri Nhật': ['japanese katsu curry rice'],
  'Bánh xèo Nhật': ['okonomiyaki japanese savory pancake'],
  'Cơm bò gyudon': ['gyudon japanese beef rice bowl'],
  'Mì lạnh Hàn Quốc': ['naengmyeon korean cold noodle soup'],
  'Cơm heo chiên xù': ['tonkatsu katsudon pork cutlet rice'],
  'Cơm gà Kung Pao': ['kung pao chicken peanuts'],
  'Mì vịt tiềm': ['braised duck leg egg noodle soup', 'mi vit tiem'],
  'Pizza': ['margherita pizza wood fired'],
  'Cơm trà cá hồi Ochazuke': ['salmon ochazuke japanese green tea rice'],
  'Cơm heo xào cay Jeyuk': ['jeyuk bokkeum korean spicy pork'],
  'Cơm gà trứng Nhật': ['oyakodon japanese chicken egg rice'],
  'Mì soba Nhật': ['zaru soba cold buckwheat noodles'],
  'Cơm cà ri Thái': ['thai green curry chicken rice'],
  'Salad cá ngừ': ['tuna nicoise salad egg bowl'],
  'Salad quinoa đậu gà': ['quinoa chickpea vegetable salad bowl'],
  'Masala dosa': ['masala dosa indian crepe chutney'],
  'Mì Ý sốt kem bacon': ['spaghetti carbonara creamy bacon'],
  'Ramen': ['tonkotsu ramen pork egg bowl'],
  'Cơm thịt băm Hambagu': ['japanese hamburg steak demi glace'],
  'Gà phô mai Hàn Quốc': ['cheese dakgalbi korean spicy chicken'],
  'Burger bò phô mai & khoai tây': ['cheeseburger and french fries'],
  'Lẩu nấm chay': ['mushroom hot pot soup asian'],
  'Cơm cá saba nướng': ['grilled saba mackerel japanese meal'],
  'Dimsum': ['dim sum dumplings bamboo steamer'],
  'Lẩu Thái một người': ['tom yum kung shrimp hot pot soup'],
  'Cơm tempura': ['tempura tendon rice bowl japan'],
  'Quesadilla': ['mexican cheese chicken quesadilla'],
  'Gà nướng kèm khoai tây': ['roast chicken with roasted potatoes'],
  'Pizza pepperoni': ['pepperoni pizza cheese slice'],
  'Mì Kalguksu hải sản': ['kalguksu korean seafood knife noodles'],
  'Gà mẹt (nhóm 2-4 người)': ['vietnamese boiled chicken herbs platter', 'hainanese poached chicken plate'],
  'Sushi cá hồi': ['salmon nigiri sushi platter'],
  'Mac & cheese': ['baked macaroni and cheese'],
  'Taco': ['mexican street tacos cilantro lime'],
  'Cơm biryani': ['chicken biryani indian basmati rice'],
  'Burrito': ['mexican beef bean burrito'],
  'Lẩu gà lá é (nhóm 2-4 người)': ['asian chicken hot pot soup herbs', 'chicken hotpot pot'],
  'Cơm cá hồi teriyaki': ['teriyaki glazed salmon rice'],
  'Cơm bò nướng Hàn': ['bulgogi korean grilled beef rice'],
  'Lẩu cá (nhóm 2-4 người)': ['canh chua ca vietnamese sour fish soup', 'asian fish hot pot'],
  'Mì Dan Dan Tứ Xuyên': ['sichuan dan dan noodles chili'],
  'Lasagna bò': ['baked beef lasagna cheese'],
  'Pizza hải sản': ['seafood shrimp squid pizza'],
  'Poke cá hồi': ['hawaiian salmon poke bowl avocado'],
  'Mì Ý hải sản': ['seafood linguine spaghetti shrimp mussels'],
  'Lẩu bò cá nhân': ['shabu shabu sliced beef hot pot'],
  'Lẩu bò ăn nhóm': ['chinese spicy beef hot pot table'],
  'Chole bhature': ['chole bhature indian curry bread'],
  'Mì Ý pesto': ['basil pesto pasta pine nuts'],
  'Fish & chips': ['british fish and chips fries'],
  'Mì Ý sốt cà chua & phô mai': ['spaghetti tomato basil parmesan'],
  'Lẩu riêu cua bắp bò': ['vietnamese hot pot beef tofu soup', 'asian beef hotpot simmering'],
  'Cơm lươn Nhật': ['unagi donburi grilled eel rice'],
  'Lẩu Thái hải sản': ['thai seafood tom yum hot pot'],
  'Bò bít tết': ['grilled ribeye beef steak plate'],
  'Cá hồi áp chảo': ['pan seared salmon fillet crispy skin'],
  'Palak paneer kèm cơm': ['palak paneer spinach cheese indian'],
  'Lẩu dê (nhóm 2-4 người)': ['lamb mutton hot pot stew asian'],
  'Gà tandoori kèm naan': ['tandoori chicken garlic naan'],
  'Mì Ý cá hồi': ['creamy salmon pasta fettuccine'],
  'Sườn nướng BBQ': ['barbecue pork ribs glazed'],
  'Hải sản hấp nướng': ['grilled seafood platter lobster shrimp'],
  'Buffet lẩu': ['yuan yang hot pot buffet table'],
  'Gà hầm sâm Samgyetang': ['samgyetang korean ginseng chicken soup'],
  'Nướng Hàn Quốc': ['korean bbq samgyeopsal pork grill'],
  'Cơm risotto': ['creamy mushroom risotto parmesan'],
  'Canh sườn bò Galbitang kèm cơm': ['galbitang korean beef short rib soup'],
  'Buffet nướng': ['yakiniku grilled meat platter bbq'],
  'Nướng Nhật Yakiniku': ['japanese yakiniku wagyu beef grill'],

  // === 150 - 197 ===
  'Lạc rang': ['roasted salted peanuts bowl'],
  'Dưa chuột': ['sliced fresh cucumber salad plate'],
  'Nem chua rán': ['fried spring rolls snack vietnam', 'crispy fried pork sticks'],
  'Gỏi xoài khô bò': ['vietnamese green mango salad shrimp beef', 'thai green mango salad'],
  'Khoai tây chiên': ['crispy golden french fries'],
  'Ngô chiên': ['buttered sweet corn dish', 'crispy fried corn kernels'],
  'Đậu hũ chiên sả': ['crispy deep fried tofu cubes'],
  'Rau muống xào tỏi': ['stir fried morning glory water spinach garlic'],
  'Đậu bắp nướng': ['grilled okra skewers dish', 'roasted fried okra'],
  'Cà tím nướng mỡ hành': ['asian grilled eggplant garlic scallion'],
  'Đậu tẩm hành': ['fried tofu green onions sauce asian'],
  'Ngọn su su xào tỏi': ['stir fried green vegetables garlic asian'],
  'Nghêu hấp sả': ['steamed clams lemongrass broth'],
  'Hàu sữa nướng mỡ hành': ['grilled oysters on half shell garlic'],
  'Sò điệp nướng mỡ hành': ['grilled scallops on half shell butter'],
  'Ốc móng tay xào rau muống': ['stir fried razor clams garlic chili'],
  'Cải thìa xào nấm': ['stir fried bok choy shiitake mushrooms'],
  'Rau củ luộc chấm kho quẹt': ['boiled vegetables dipping sauce vietnam', 'steamed vegetables asian dip'],
  'Chân gà sả tắc': ['spicy chicken feet salad lime chili', 'marinated chicken feet asian'],
  'Nộm xoài tép khô': ['som tum green papaya mango dried shrimp salad'],
  'Chân gà sốt Thái': ['spicy chili chicken feet dish'],
  'Tai heo bóp thính': ['sliced pig ear salad chili asian'],
  'Sò huyết xào me': ['stir fried cockles chili sauce'],
  'Ốc len xào dừa': ['cooked sea snails coconut sauce vietnam', 'vietnamese snail dish oc'],
  'Tôm nướng muối ớt': ['grilled prawns shrimp skewers'],
  'Lòng gà xào mướp': ['stir fried chicken gizzards vegetables'],
  'Tóp mỡ xào dưa': ['crispy pork belly cracklings dish'],
  'Dồi sụn nướng': ['grilled asian pork sausage sliced'],
  'Mực khô nướng xé': ['dried shredded squid snack asian'],
  'Lưỡi vịt rang muối': ['fried duck tongues chinese dish', 'crispy salted duck dish'],
  'Sụn gà chiên mắm': ['nankotsu karaage fried chicken cartilage'],
  'Gà chiên mắm': ['vietnamese fish sauce fried chicken wings'],
  'Ba chỉ rang riềng': ['caramelized crispy pork belly asian'],
  'Gân bò cháy tỏi': ['braised beef tendon Chinese dish'],
  'Sụn gà rang muối': ['crispy popcorn chicken salt chili'],
  'Ếch xào sả ớt': ['stir fried frog legs chili garlic dish'],
  'Vịt cháy tỏi': ['crispy roast duck chopped plate'],
  'Ếch chiên bơ': ['fried frog legs garlic parsley plate'],
  'Râu mực chiên mắm': ['crispy fried calamari squid tentacles'],
  'Má đào cháy tỏi': ['kor moo yang Thai grilled pork neck'],
  'Mực trứng chiên lá lốt': ['crispy fried baby squid plate'],
  'Ba chỉ nướng riềng mẻ': ['grilled pork belly slices bbq'],
  'Lòng xào dưa': ['stir fried pork tripe intestines pickled greens'],
  'Bò xào cần': ['chinese beef stir fry celery vegetables'],
  'Mực hấp gừng sả': ['thai steamed squid lime chili ginger'],
  'Bò lúc lắc (đĩa nhậu)': ['cubed shaking beef onions peppers'],
  'Chim câu quay': ['cantonese crispy roasted squab pigeon dish'],
  'Dạ dày cháy tỏi': ['stir fried pork stomach tripe chili'],

  // === 198 - 293 ===
  'Chuối': ['ripe yellow bananas fruit'],
  'Bắp luộc': ['boiled sweet corn on the cob'],
  'Kem chuối': ['banana popsicle ice cream coconut'],
  'Bánh flan': ['creme caramel flan custard dessert'],
  'Tào phớ': ['douhua sweet tofu pudding ginger syrup'],
  'Bắp nướng mỡ hành': ['vietnamese grilled corn scallion oil', 'charcoal grilled corn cob'],
  'Hạt hướng dương': ['roasted sunflower seeds snack bowl'],
  'Đậu phộng rang': ['roasted peanuts in shell snack'],
  'Đậu nành rang': ['dry roasted soybeans edamame snack'],
  'Chuối chiên': ['fried banana fritters pisang goreng'],
  'Bánh bò hấp': ['banh bo vietnamese steamed honeycomb cake'],
  'Bánh tiêu': ['hollow fried sesame bread Chinese'],
  'Bánh da lợn': ['banh da lon pandan steamed layer cake'],
  'Bánh chuối hấp': ['vietnamese steamed banana cake coconut'],
  'Cam': ['fresh sliced orange citrus fruit'],
  'Cóc': ['ambarella green fruit tropical', 'green sour plum fruit'],
  'Hạt bí rang': ['roasted green pumpkin seeds pepitas'],
  'Ổi': ['fresh pink guava fruit sliced'],
  'Dưa hấu': ['fresh red watermelon slices'],
  'Khoai lang nướng': ['japanese roasted sweet potato yakiimo'],
  'Rong biển sấy': ['roasted korean seaweed gim snack'],
  'Sữa chua nếp cẩm': ['black glutinous rice dessert coconut yogurt'],
  'Quýt': ['fresh tangerine mandarin oranges'],
  'Thanh long': ['fresh dragon fruit pitaya sliced'],
  'Chè đậu đỏ': ['sweet red bean soup azuki dessert'],
  'Chè trôi nước': ['tangyuan glutinous rice balls ginger soup', 'che troi nuoc'],
  'Bánh bò nướng': ['green pandan honeycomb cake'],
  'Bánh khoai mì nướng': ['baked cassava cake golden slices'],
  'Chè bưởi': ['vietnamese sweet dessert soup coconut milk'],
  'Bánh su kem': ['choux cream puffs profiteroles'],
  'Chè đậu xanh': ['sweet mung bean dessert soup bowl'],
  'Bánh đúc lá dứa': ['pandan green layer kuih dessert'],
  'Bánh cam': ['fried sesame balls jian dui'],
  'Sữa chua mít': ['jackfruit coconut dessert bowl'],
  'Bánh trứng nướng': ['portuguese egg tarts pastel de nata'],
  'Bánh tráng bơ': ['vietnamese rice paper street snack'],
  'Xúc xích nướng': ['grilled sausages on skewers street food'],
  'Bánh nậm': ['banh nam hue banana leaf dumpling', 'steamed banana leaf rice cake'],
  'Bánh rán mặn': ['vietnamese fried glutinous rice balls banh ran'],
  'Bánh giò': ['banh gio banana leaf rice dumpling', 'pyramid rice dumpling vietnam'],
  'Bánh đúc nóng': ['banh duc vietnamese savory rice pudding'],
  'Khoai lang kén': ['fried sweet potato balls snack'],
  'Bánh tráng nướng': ['banh trang nuong vietnamese pizza'],
  'Hạt dẻ rang': ['roasted chestnuts street snack'],
  'Nhãn': ['fresh longan fruit peeled'],
  'Mãng cầu ta': ['fresh sugar apple custard apple fruit'],
  'Xoài chín': ['ripe yellow mango sliced cubes'],
  'Chôm chôm': ['fresh red rambutan fruit'],
  'Vú sữa': ['star apple fruit cut half', 'tropical purple star apple'],
  'Táo': ['fresh crisp red apples fruit'],
  'Roi mận miền Nam': ['red wax apple java apple fruit'],
  'Chè khoai dẻo': ['taiwanese taro sweet potato balls dessert'],
  'Chè sương sa hạt lựu': ['tub tim krob water chestnut coconut dessert'],
  'Chè ba màu': ['che ba mau vietnamese three color dessert'],
  'Kem xôi': ['coconut ice cream with sticky rice'],
  'Chè đậu đen': ['sweet black bean dessert soup'],
  'Khô gà lá chanh': ['shredded dried chicken pork floss snack'],
  'Bắp xào tôm khô': ['vietnamese stir fried corn dried shrimp'],
  'Trứng cút lộn xào me': ['braised quail eggs sauce asian'],
  'Cá viên chiên': ['fried curry fish balls skewers'],
  'Bánh tráng trộn': ['banh trang tron vietnamese rice paper salad'],
  'Khoai tây chiên (ăn vặt)': ['french fries with ketchup'],
  'Bánh tráng cuốn': ['vietnamese fresh pork herb rice paper rolls'],
  'Bánh khọt': ['banh khot mini shrimp pancakes vietnam'],
  'Mực rim me': ['spicy seasoned dried squid snack'],
  'Bánh gối': ['crispy curry puffs fried empanadas'],
  'Vải': ['fresh red lychee fruit'],
  'Thơm dứa': ['fresh sliced yellow pineapple'],
  'Mít': ['ripe yellow jackfruit flesh bulbs'],
  'Dưa lưới': ['sliced cantaloupe melon fruit'],
  'Bưởi': ['peeled pomelo citrus segments'],
  'Chè Thái': ['es teler halo halo tropical fruit coconut dessert'],
  'Kem dừa': ['coconut ice cream in coconut shell'],
  'Há cảo tôm': ['har gow crystal shrimp dumplings'],
  'Bột chiên': ['bot chien vietnamese fried rice cake egg'],
  'Sủi cảo chiên': ['pan fried gyoza potstickers dumplings'],
  'Bánh bột lọc': ['banh bot loc clear tapioca shrimp dumplings'],
  'Bánh bèo': ['banh beo hue steamed rice cakes'],
  'Takoyaki': ['takoyaki japanese octopus balls'],
  'Đu đủ': ['ripe orange papaya cut half'],
  'Sapoche': ['ripe sapodilla chikoo brown fruit'],
  'Măng cụt': ['fresh purple mangosteen white segments'],
  'Nho': ['fresh red green grapes bunch'],
  'Bông lan trứng muối': ['pork floss salted egg sponge cake'],
  'Ốc luộc': ['boiled sea snails lemongrass bowl'],
  'Nem chua rán (ăn vặt)': ['crispy breaded fried snack sticks dipping sauce'],
  'Trái cây dầm': ['mixed tropical fruit bowl yogurt'],
  'Hạt điều rang': ['roasted cashew nuts bowl'],
  'Khô bò sợi': ['spicy beef jerky strips'],
  'Ốc xào dừa': ['garlic butter escargot cooked snails'],
  'Sò điệp nướng mỡ hành (ăn vặt)': ['pan seared scallops herbs'],
  'Phô mai que': ['fried breaded mozzarella cheese sticks'],
  'Sầu riêng': ['fresh yellow durian fruit pulp'],
  'Bánh cheesecake': ['creamy cheesecake slice berry'],
  'Chân gà sả tắc (ăn vặt)': ['dim sum braised chicken feet'],
  'Chân gà nướng': ['barbecued grilled chicken feet skewers'],

  // === 294 - 365 (Đồ uống) ===
  'Nước lọc đóng chai': ['clear plastic bottle mineral water'],
  'Sữa đậu nành': ['fresh soy milk glass soybeans'],
  'Trà xanh': ['hot green tea cup japanese'],
  'Hồng trà': ['iced black tea glass lemon'],
  'Trà chanh': ['iced lemon tea glass mint'],
  'Trà tắc': ['iced calamansi lime tea glass'],
  'Nước chanh': ['fresh iced lemonade glass'],
  'Nước mía': ['fresh sugarcane juice iced glass'],
  'Nước sâm': ['asian herbal cooling tea glass'],
  'Sâm bí đao': ['iced winter melon tea glass'],
  'Nước rau má': ['green herbal vegetable juice glass'],
  'Nước chanh muối': ['salted lime iced drink glass'],
  'Cà phê đen đá': ['ca phe den da vietnamese iced black coffee'],
  'Trà ô long': ['oolong tea cup pot'],
  'Rau má đậu xanh': ['iced matcha green bean drink glass'],
  'Nước dừa': ['fresh young green coconut drink straw'],
  'Sữa hạt sen mè đen': ['black sesame soup latte bowl'],
  'Sữa đậu xanh cốt dừa': ['creamy coconut milk drink glass'],
  'Nước sấu': ['iced sour plum lime drink glass'],
  'Sữa chua đá': ['iced sweet lassi yogurt glass'],
  'Nước mơ': ['umeshu japanese plum drink ice'],
  'Nước chanh dây': ['fresh passion fruit juice glass'],
  'Cà phê muối': ['iced coffee with salted cream foam'],
  'Bạc xỉu': ['layered iced latte white coffee glass'],
  'Cà phê sữa đá': ['ca phe sua da vietnamese iced coffee'],
  'Trà sữa Thái': ['thai iced milk tea orange glass'],
  'Cacao sữa': ['iced chocolate milk glass'],
  'Trà vải': ['iced lychee fruit tea glass'],
  'Sinh tố dưa gang': ['honeydew cantaloupe melon smoothie'],
  'Nước ép dứa': ['fresh pineapple juice glass'],
  'Nước ép ổi': ['fresh pink guava juice glass'],
  'Nước ép cam': ['fresh squeezed orange juice glass'],
  'Nước ép dưa hấu': ['fresh red watermelon juice glass'],
  'Nước ép cà rốt': ['fresh carrot juice glass'],
  'Nước ép cóc': ['fresh green apple lime juice glass'],
  'Soda việt quất': ['sparkling blueberry berry soda glass'],
  'Soda chanh': ['sparkling lime mojito soda glass'],
  'Soda dâu': ['sparkling strawberry soda ice glass'],
  'Espresso': ['espresso shot crema ceramic cup'],
  'Trà sữa khoai môn': ['purple taro bubble milk tea'],
  'Trà sữa lài': ['iced jasmine milk tea glass'],
  'Trà sữa trà xanh': ['iced matcha bubble milk tea pearls'],
  'Trà sữa ô long': ['taiwanese pearl oolong milk tea'],
  'Trà sữa trân châu': ['boba bubble milk tea tapioca pearls'],
  'Trà đào cam sả': ['iced peach tea orange slices'],
  'Trà nhãn sen': ['iced longan herbal sweet tea'],
  'Trà mãng cầu': ['iced tropical citrus fruit tea'],
  'Trà xoài': ['iced mango tea glass'],
  'Sinh tố chuối': ['creamy banana smoothie glass'],
  'Sinh tố bơ': ['vietnamese avocado smoothie sinh to bo'],
  'Sinh tố xoài': ['mango smoothie lassi glass'],
  'Sinh tố mãng cầu': ['creamy white coconut soursop smoothie'],
  'Sinh tố sapoche': ['chocolate caramel fruit milkshake glass'],
  'Nước ép táo': ['clear apple juice glass'],
  'Nước ép bưởi': ['pink grapefruit juice glass'],
  'Sữa chua chanh dây': ['yogurt parfait with passion fruit mango'],
  'Sữa chua việt quất': ['blueberry yogurt smoothie glass'],
  'Sữa tươi trân châu đường đen': ['brown sugar boba fresh milk'],
  'Cà phê trứng': ['vietnamese egg coffee ca phe trung'],
  'Americano': ['iced caffe americano glass'],
  'Matcha latte': ['iced matcha green tea latte'],
  'Cacao kem muối': ['hot chocolate with whipped cream mug'],
  'Sinh tố dâu': ['fresh pink strawberry smoothie glass'],
  'Cà phê ủ lạnh': ['cold brew coffee glass ice'],
  'Cà phê cốt dừa': ['vietnamese iced coconut coffee blended'],
  'Matcha latte dâu': ['iced strawberry matcha layered latte'],
  'Hojicha latte': ['roasted green tea hojicha latte'],
  'Bánh quy kem đá xay': ['cookies and cream oreo milkshake'],
  'Matcha đá xay': ['matcha green tea frappuccino whipped cream'],
  'Sô cô la đá xay': ['chocolate mocha frappuccino whipped cream'],
  'Cappuccino': ['cappuccino foam latte art cup'],
  'Latte': ['caffe latte art coffee cup'],
};

const SUBCATEGORY_FALLBACK: Record<string, string> = {
  'Bánh mì & cuốn': 'vietnamese spring rolls banh mi',
  'Cơm & xôi': 'asian rice dish meal',
  'Bún, phở & mì': 'asian noodle soup bowl',
  'Lẩu & cháo': 'asian hot pot soup',
  'Nướng & chiên': 'grilled bbq meat platter',
  'Pizza & pasta': 'italian pasta pizza dish',
  'Salad & món nhẹ': 'fresh healthy salad bowl',
  'Rau, đậu & lạc': 'asian stir fried vegetables tofu',
  'Món chiên': 'crispy fried asian appetizer',
  'Thịt & hải sản': 'cooked seafood meat dish asian',
  'Trái cây & Ăn nhẹ': 'fresh tropical fruits plate',
  'Món ngọt': 'asian sweet dessert bowl',
  'Món mặn': 'vietnamese street food snack',
  'Cà phê': 'iced coffee latte glass',
  'Trà sữa': 'boba bubble milk tea',
  'Trà & trà trái cây': 'iced fruit tea glass',
  'Giải khát': 'refreshing iced drink glass',
  'Nước ép': 'fresh fruit juice glass',
  'Sinh tố': 'fruit smoothie milkshake glass',
  'Sữa & sữa hạt': 'milk drink glass',
  'Sữa chua uống': 'fruit yogurt cup',
  'Soda & nước đóng chai': 'sparkling fruit soda drink',
  'Matcha & cacao': 'matcha chocolate latte drink',
  'Đá xay': 'blended frappuccino milkshake',
};

/**
 * Kiểm tra thực tế bằng HTTP GET mô phỏng Mobile App (không gửi User-Agent trình duyệt)
 * Đảm bảo tải được cả trên OkHttp (Coil/Retrofit) và Dalvik (Android HttpURLConnection)
 */
async function verifyMobileImageGet(url: string): Promise<{ ok: boolean; reason?: string; contentType?: string; bytes?: number }> {
  if (!url || !url.startsWith('https://')) {
    return { ok: false, reason: 'empty_or_non_https' };
  }
  for (const rx of BANNED_URL_OR_TITLE) {
    if (rx.test(url)) {
      return { ok: false, reason: `banned_url_pattern:${rx.source}` };
    }
  }

  for (const ua of [MOBILE_OKHTTP_UA, MOBILE_DALVIK_UA]) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': ua,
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
        return { ok: false, reason: `http_${res.status}_on_${ua.slice(0, 6)}` };
      }

      if (res.url.includes('photo_unavailable') || res.url.includes('wikimedia.org')) {
        try {
          await res.body?.cancel();
        } catch {}
        return { ok: false, reason: 'redirected_to_unavailable_or_wikimedia' };
      }

      const rawCt = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_CONTENT_TYPES.has(rawCt)) {
        try {
          await res.body?.cancel();
        } catch {}
        return { ok: false, reason: `invalid_content_type:${rawCt}` };
      }

      // Đọc thực tế body ảnh trên lần kiểm tra đầu tiên (okhttp) để chắc chắn file > 8KB, không rỗng/hỏng
      if (ua === MOBILE_OKHTTP_UA) {
        const buf = await res.arrayBuffer();
        if (buf.byteLength < 8000) {
          return { ok: false, reason: `image_too_small:${buf.byteLength}b` };
        }
      } else {
        try {
          await res.body?.cancel();
        } catch {}
      }
    } catch (err: any) {
      return { ok: false, reason: `fetch_error:${err?.message || 'unknown'}` };
    }
  }

  return { ok: true };
}

let lastOpenverseCallAt = 0;

async function searchOpenverse(query: string, page = 1): Promise<Array<{ url: string; title: string; source: string }>> {
  // Giữ tốc độ ~700ms/request (< 85 req/min) để không bao giờ chạm giới hạn 100/min của Openverse
  const elapsed = Date.now() - lastOpenverseCallAt;
  if (elapsed < 700) {
    await new Promise((r) => setTimeout(r, 700 - elapsed));
  }
  lastOpenverseCallAt = Date.now();

  const apiUrl = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(
    query
  )}&excluded_source=wikimedia&extension=jpg,jpeg,png,webp&page_size=20&page=${page}`;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(apiUrl, {
        headers: { Accept: 'application/json' },
      });
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
        continue;
      }
      if (!res.ok) return [];
      const data = await res.json();
      const results = (data?.results || []) as any[];
      const out: Array<{ url: string; title: string; source: string }> = [];

      for (const item of results) {
        const u = String(item.url || '').trim();
        const title = String(item.title || '').trim();
        const tags = ((item.tags || []) as any[]).map((t) => String(t.name || '')).join(' ');
        const combined = `${title} ${tags}`;

        if (!u.startsWith('https://')) continue;
        let banned = false;
        for (const rx of BANNED_URL_OR_TITLE) {
          if (rx.test(u) || rx.test(title)) {
            banned = true;
            break;
          }
        }
        if (banned) continue;

        const w = Number(item.width || 800);
        const h = Number(item.height || 600);
        if (w < 400 || h < 280) continue;

        if (!FOOD_RELEVANCE_REGEX.test(combined)) continue;

        out.push({ url: u, title, source: String(item.source || 'openverse') });
      }
      return out;
    } catch {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  return [];
}

function generatePreviewHtml(foods: FoodItem[], titlesById: Record<string, string>): string {
  const cards = foods
    .map(
      (f) => `
      <div class="card" data-search="${(f.id + ' ' + f.name + ' ' + f.mainGroup + ' ' + f.subCategory).toLowerCase()}">
        <div class="img-wrap">
          <span class="badge">${f.id}</span>
          <span class="group-badge">${f.subCategory}</span>
          <img src="${f.imageUrl}" alt="${f.name}" loading="lazy" onerror="this.parentElement.classList.add('img-error')" />
        </div>
        <div class="info">
          <h3>${f.name}</h3>
          <p class="meta">${f.mainGroup} • ${f.price.toLocaleString('vi-VN')}đ ${f.isVegetarian ? '• 🌱 Chay' : ''}</p>
          <p class="file" title="${titlesById[f.id] || ''}">${titlesById[f.id] || ''}</p>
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
  <title>Xem trước 365 Món Ăn (Mobile-Verified 1-1) — Hôm Nay Ăn Gì?</title>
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
      <h1>📱 Kiểm tra 365 Món Ăn (100% Mobile OkHttp/Android Verified)</h1>
      <p class="stats">Tổng cộng: ${foods.length} món • ${new Set(foods.map((x) => x.imageUrl)).size} URL ảnh độc nhất tải trực tiếp trên Android & Web (0 Wikimedia)</p>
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

async function syncToPostgresIfConfigured(foods: FoodItem[]): Promise<void> {
  const dbUrl = process.env.DATABASE_URL || '';
  if (!dbUrl.startsWith('postgres://') && !dbUrl.startsWith('postgresql://')) {
    console.log(
      `ℹ️ DATABASE_URL trong .env hiện là "${dbUrl}". Đã lưu 365 ảnh Mobile-verified vào prisma/foods_exact_365.json (autoSeed chỉ nạp khi bảng Food rỗng).`
    );
    return;
  }

  const forceOverwrite = process.argv.includes('--force-db-overwrite');
  const prisma = new PrismaClient();
  try {
    const existingCount = await prisma.food.count();
    if (existingCount > 0 && !forceOverwrite) {
      console.log(
        `📦 Bảng Food trên PostgreSQL hiện đã có ${existingCount} món ăn — bỏ qua ghi đè (truyền --force-db-overwrite nếu thực sự muốn nạp lại từ đầu).`
      );
      return;
    }

    if (existingCount > 0 && forceOverwrite) {
      console.log('🗑️ Đang xóa dữ liệu cũ trong bảng Food trên PostgreSQL (--force-db-overwrite)...');
      await prisma.food.deleteMany({});
    }
    const payload = foods.map(({ restaurant: _r, ...rest }) => rest);
    await prisma.food.createMany({ data: payload, skipDuplicates: true });
    console.log(`🎉 Đã nạp thành công ${await prisma.food.count()} món ăn vào PostgreSQL!`);
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  const exactPath = path.resolve(process.cwd(), 'prisma/foods_exact_365.json');
  const rootFoodsPath = path.resolve(process.cwd(), 'foods.json');
  const previewPath = path.resolve(process.cwd(), 'preview-foods.html');

  const foods: FoodItem[] = JSON.parse(fs.readFileSync(exactPath, 'utf-8'));

  // Bước 1: Quét kiểm tra thực tế toàn bộ 365 món bằng HTTP GET mobile (okhttp/Dalvik)
  console.log('📱 Bước 1: Đang quét kiểm tra thực tế 365 imageUrl hiện tại bằng Mobile HTTP GET...');
  const brokenIndices: number[] = [];
  const usedUrls = new Set<string>();
  const titlesById: Record<string, string> = {};

  const batchSize = 25;
  for (let i = 0; i < foods.length; i += batchSize) {
    const slice = foods.slice(i, i + batchSize);
    const checks = await Promise.all(slice.map((f) => verifyMobileImageGet(f.imageUrl)));
    checks.forEach((res, idx) => {
      const realIdx = i + idx;
      const item = foods[realIdx];
      if (!res.ok || usedUrls.has(item.imageUrl)) {
        brokenIndices.push(realIdx);
      } else {
        usedUrls.add(item.imageUrl);
        titlesById[item.id] = 'verified-mobile';
      }
    });
  }

  console.log(
    `📊 Kết quả quét: ${foods.length - brokenIndices.length}/${foods.length} ảnh hợp lệ trên Mobile, ${brokenIndices.length}/${foods.length} ảnh cần thay thế (bị chặn 403 Wikimedia / sai định dạng / trùng lặp).`
  );

  // Bước 2: Thay thế toàn bộ ảnh bị lỗi bằng nguồn không chặn mobile, kiểm tra HTTP GET thực tế từng ảnh
  console.log(`\n🔄 Bước 2: Đang tìm & xác thực HTTP GET Mobile cho ${brokenIndices.length} món...`);

  for (let k = 0; k < brokenIndices.length; k++) {
    const idx = brokenIndices[k];
    const food = foods[idx];
    const rawSpecific = EXACT_MOBILE_QUERIES[food.name] || [];
    const shortSpecific = rawSpecific
      .map((s) => s.split(/\s+/).slice(0, 2).join(' '))
      .filter((s) => s.length >= 3);
    const strippedAscii = food.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/\(.*?\)/g, '')
      .trim();

    const subFb = SUBCATEGORY_FALLBACK[food.subCategory] || 'vietnamese food';
    const shortSubFb = subFb.split(/\s+/).slice(0, 2).join(' ');

    const queries = Array.from(
      new Set([
        ...rawSpecific,
        ...shortSpecific,
        strippedAscii,
        food.name,
        subFb,
        shortSubFb,
        food.mainGroup === 'Đồ uống' ? 'iced drink' : 'asian food',
      ])
    ).filter(Boolean);

    let matchedUrl = '';
    let matchedTitle = '';

    for (const q of queries) {
      const pagesToTry = q === shortSubFb || q === 'iced drink' || q === 'asian food' ? [1, 2, 3] : [1];
      for (const pg of pagesToTry) {
        const candidates = await searchOpenverse(q, pg);
        for (const cand of candidates) {
          if (usedUrls.has(cand.url)) continue;
          const check = await verifyMobileImageGet(cand.url);
          if (check.ok) {
            matchedUrl = cand.url;
            matchedTitle = `${cand.source}: ${cand.title}`;
            usedUrls.add(cand.url);
            break;
          }
        }
        if (matchedUrl) break;
      }
      if (matchedUrl) break;
    }

    if (!matchedUrl) {
      throw new Error(`Không tìm được ảnh Mobile-verified độc nhất cho ${food.id} (${food.name})`);
    }

    food.imageUrl = matchedUrl;
    titlesById[food.id] = matchedTitle;
    if ((k + 1) % 10 === 0) {
      fs.writeFileSync(exactPath, JSON.stringify(foods, null, 2), 'utf-8');
    }
    console.log(
      `[${String(k + 1).padStart(3, '0')}/${brokenIndices.length}] ${food.id} | ${food.name} -> ${matchedTitle.slice(0, 65)}`
    );
  }

  // Bước 3: Kiểm tra hậu kiểm 100% 365 món không còn bất kỳ link wikimedia/svg/403 nào
  console.log('\n✅ Bước 3: Đang chạy hậu kiểm HTTP GET Mobile lần cuối cho toàn bộ 365 món...');
  let finalPass = 0;
  for (let i = 0; i < foods.length; i += 30) {
    const chunk = foods.slice(i, i + 30);
    const results = await Promise.all(chunk.map((f) => verifyMobileImageGet(f.imageUrl)));
    for (let j = 0; j < results.length; j++) {
      if (!results[j].ok) {
        throw new Error(`Hậu kiểm thất bại ở ${chunk[j].id}: ${results[j].reason} (${chunk[j].imageUrl})`);
      }
      finalPass++;
    }
  }
  console.log(`🎯 Hậu kiểm hoàn hảo: ${finalPass}/${foods.length} ảnh tải thành công HTTP 200 (jpeg/png/webp) trên Mobile!`);

  fs.writeFileSync(exactPath, JSON.stringify(foods, null, 2), 'utf-8');
  fs.writeFileSync(rootFoodsPath, JSON.stringify(foods, null, 2), 'utf-8');
  fs.writeFileSync(previewPath, generatePreviewHtml(foods, titlesById), 'utf-8');

  console.log('\n=== 10 MÓN ĐẦU TIÊN SAU KHI SỬA CHO MOBILE ===');
  for (const f of foods.slice(0, 10)) {
    console.log(`${f.id} | ${f.name} | ${f.imageUrl}`);
  }

  await syncToPostgresIfConfigured(foods);
}

main().catch((err) => {
  console.error('❌ Lỗi:', err);
  process.exit(1);
});
