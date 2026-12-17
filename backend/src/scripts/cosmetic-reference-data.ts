// Manually curated product facts, not scraped reviews or live shop offers.
// Empty fields are deliberate: no inferred INCI, skin compatibility or usage.
const hada = 'https://hadalabo.com.vn/danh-muc/dong-san-pham/advanced-nourish/';
const cocoon = 'https://cocoonvietnam.com/san-pham/';
const lrp = 'https://www.larocheposay.vn/';
const cerave = 'https://www.cerave.com.vn/cham-soc-da/lam-sach/';
export type ReferenceItem = { key:string; name:string; brand:string; size:string; price:number; details:Record<string,any> };
const item = (key:string,name:string,brand:string,size:string,type:string,url:string,price:number,extra:Record<string,any>={}):ReferenceItem => ({
  key,name,brand,size,price,details:{productType:type,sourceType:'reference',sourceUrl:url,
    sourceCheckedAt:'2026-10-20',sourceLabel:`Biên soạn từ ${brand === 'Hada Labo Acne Care' ? 'Watsons Việt Nam' : 'website hãng'}; chưa đối chiếu nhãn lô hàng.`,
    ingredientStatus:'not_provided',ingredientList:'',keyIngredients:[],skinTypes:[],concerns:[],benefits:[],usageInstructions:'',
    warnings:['Đối chiếu thành phần và hướng dẫn trên bao bì đúng phiên bản trước khi sử dụng.'],...extra}});

export const cosmeticReferences:ReferenceItem[] = [
  item('hada-cream','Hada Labo Advanced Nourish Hyaluronic Acid Cream','Hada Labo','50 g','moisturizer',hada,227000,{concerns:['dryness'],benefits:['Kem dưỡng ẩm thuộc dòng Advanced Nourish theo danh mục hãng.']}),
  item('hada-serum','Hada Labo Advanced Nourish Hyaluronic Acid Serum','Hada Labo','30 ml','serum',hada,250000,{concerns:['dryness'],benefits:['Serum dưỡng ẩm theo danh mục hãng.']}),
  item('hada-lotion-dry','Hada Labo Advanced Nourish Lotion Normal to Dry Skin','Hada Labo','170 ml','toner',hada,214500,{skinTypes:['normal','dry'],concerns:['dryness'],benefits:['Nước dưỡng ẩm phiên bản da thường và da khô.']}),
  item('hada-lotion-oily','Hada Labo Advanced Nourish Lotion Oily Skin','Hada Labo','170 ml','toner',hada,214500,{skinTypes:['oily'],concerns:['dryness'],benefits:['Nước dưỡng ẩm phiên bản da dầu.']}),
  item('hada-cleanser','Hada Labo Advanced Nourish Hyaluronic Acid Cleanser','Hada Labo','80 g','cleanser',hada,91500,{concerns:['dryness'],benefits:['Kem rửa mặt dưỡng ẩm theo danh mục hãng.']}),
  item('hada-sensitive-cleanser','Hada Labo Advanced Nourish For Sensitive Skin Cleanser','Hada Labo','80 g','cleanser',hada,99000,{concerns:['dryness'],benefits:['Gel rửa mặt dưỡng ẩm; hãng ghi dành cho da nhạy cảm.']}),
  item('hada-cleansing-oil','Hada Labo Advanced Nourish Hyaluronic Acid Cleansing Oil','Hada Labo','200 ml','other',hada,269000,{concerns:['makeup'],benefits:['Dầu tẩy trang dưỡng ẩm theo danh mục hãng.']}),
  item('cerave-foaming','CeraVe Foaming Cleanser','CeraVe','236 ml','cleanser',cerave+'sua-rua-mat-danh-cho-da-dau',258000,{
    skinTypes:['normal','oily'],keyIngredients:['Ceramide NP/AP/EOP','Hyaluronic acid','Niacinamide'],benefits:['Theo hãng: làm sạch dầu thừa và duy trì hàng rào độ ẩm.'],
    usageInstructions:'Làm ướt da, mát-xa nhẹ theo vòng tròn rồi rửa lại với nước.',ingredientStatus:'complete',
    ingredientList:'Aqua / Water / Eau, Cocamidopropyl Hydroxysultaine, Glycerin, Sodium Lauroyl Sarcosinate, Peg-150 Pentaerythrityl Tetrastearate, Niacinamide, Peg-6 Caprylic/Capric Glycerides, Sodium Methyl Cocoyl Taurate, Propylene Glycol, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Methylparaben, Sodium Chloride, Sodium Lauroyl Lactylate, Cholesterol, Disodium EDTA, Propylparaben, Citric Acid, Tetrasodium EDTA, Hydrolyzed Hyaluronic Acid, Phytosphingosine, Xanthan Gum.'}),
  item('cerave-hydrating','CeraVe Hydrating Cleanser','CeraVe','236 ml','cleanser',cerave+'sua-rua-mat-danh-cho-da-thuong-va-da-kho',270000,{
    skinTypes:['dry'],concerns:['dryness'],keyIngredients:['Ceramide NP/AP/EOP','Hyaluronic acid'],benefits:['Theo hãng: làm sạch dịu nhẹ, duy trì độ ẩm cho da khô.'],
    usageInstructions:'Làm ướt da, mát-xa nhẹ theo vòng tròn rồi rửa lại với nước.',ingredientStatus:'complete',
    ingredientList:'Aqua / Water / Eau, Glycerin, Cetearyl Alcohol, Peg-40 Stearate, Stearyl Alcohol, Potassium Phosphate, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Glyceryl Stearate, Behentrimonium Methosulfate, Sodium Lauroyl Lactylate, Sodium Hyaluronate, Cholesterol, Phenoxyethanol, Disodium EDTA, Dipotassium Phosphate, Tocopherol, Phytosphingosine, Xanthan Gum, Cetyl Alcohol, Polysorbate 20, Ethylhexylglycerin'}),
  item('lrp-retinol','La Roche-Posay Retinol B3 Serum','La Roche-Posay','30 ml','serum',lrp+'retinol/retinol-b3-serum',1100000,{
    concerns:['fine_lines'],keyIngredients:['Retinol','Vitamin B3'],benefits:['Theo hãng: chăm sóc nếp nhăn và cải thiện vẻ đều màu.'],
    usageInstructions:'Theo trang hãng: dùng cho mặt và cổ vào buổi tối; kết hợp chống nắng hàng ngày. Xem nhãn trước khi dùng.',
    warnings:['Sản phẩm có retinol; không tự đề xuất chỉ từ điểm nếp nhăn trên selfie. Cần hỏi kinh nghiệm dùng hoạt chất, tình trạng kích ứng và đối chiếu hướng dẫn phù hợp.']}),
  item('lrp-hyalu','La Roche-Posay Hyalu B5 Serum','La Roche-Posay','30 ml','serum',lrp+'hyalu-b5/serum-hyalu-b5',1050000,{
    skinTypes:['dry'],concerns:['dryness','fine_lines'],keyIngredients:['Hyaluronic acid','Panthenol','Madecassoside'],benefits:['Theo hãng: dưỡng ẩm, hỗ trợ vẻ căng mịn.'],
    usageInstructions:'Thoa vùng mặt vào sáng và/hoặc tối theo trang hãng.',warnings:['Không thoa lên vết thương hở.','Đối chiếu nhãn phiên bản thực tế; INCI nguồn có Alcohol Denat và Parfum.'],ingredientStatus:'complete',
    ingredientList:'AQUA / WATER, GLYCERIN, ALCOHOL DENAT, PROPYLENE GLYCOL, PANTHENOL, PENTYLENE GLYCOL, DIMETHICONE, PEG-6 CAPRYLIC/CAPRIC GLYCERIDES, PPG-6-DECYLTETRADECETH-30, GLYCERYL ISOSTEARATE, MADECASSOSIDE, SODIUM HYALURONATE, AMMONIUM POLYACRYLOYLDIMETHYL TAURATE, DISODIUM EDTA, HYDROLYZED HYALURONIC ACID, CAPRYLYL GLYCOL, CITRIC ACID, XANTHAN GUM, BUTYLENE GLYCOL, TOCOPHEROL, PHENOXYETHANOL, PARFUM / FRAGRANCE'}),
  item('lrp-cicaplast','La Roche-Posay Cicaplast Baume B5+','La Roche-Posay','Một tuýp; chưa xác minh dung tích','moisturizer',lrp+'cicaplast/cicaplast-baume-b5-plus',350000,{
    skinTypes:['normal','dry','oily','combination'],concerns:['dryness'],keyIngredients:['Panthenol','Chiết xuất rau má','Bơ hạt mỡ'],benefits:['Theo hãng: hỗ trợ hàng rào độ ẩm và làm dịu da.'],
    usageInstructions:'Theo hãng: dùng hai lần mỗi ngày trên da đã làm sạch.',warnings:['Tránh vùng mắt và vết thương hở.','Chưa xác minh dung tích của SKU demo; kiểm tra nhãn khi mua thật.']}),
  item('lrp-anthelios','La Roche-Posay Anthelios UVMune 400 Invisible Fluid','La Roche-Posay','Một chai; chưa xác minh dung tích','sunscreen',lrp+'anthelios/anthelios-uvmune400-invisible-fluid',550000,{
    concerns:['sun_protection'],keyIngredients:['Mexoryl 400'],benefits:['Theo hãng: bảo vệ da trước UVA và UVB.'],usageInstructions:'Dùng trước khi ra nắng, thoa lại thường xuyên, nhất là sau khi đổ mồ hôi hoặc lau mặt.'}),
  item('cocoon-micellar','Cocoon Nước tẩy trang bí đao','Cocoon','500 ml','other',cocoon+'nuoc-tay-trang-bi-dao-500ml',299000,{
    skinTypes:['oily','combination'],concerns:['makeup','acne'],keyIngredients:['Chiết xuất bí đao','Rau má','Tinh dầu tràm trà'],benefits:['Theo hãng: làm sạch lớp trang điểm, bụi bẩn và dầu thừa.'],
    usageInstructions:'Thấm vào bông tẩy trang rồi lau nhẹ mặt.',warnings:['Chỉ dùng ngoài da.','Đậy kín, bảo quản khô mát.'],ingredientStatus:'complete',
    ingredientList:'AQUA/WATER, POLYGLYCERYL-4 LAURATE/SEBACATE, POLYGLYCERYL-4 CAPRYLATE/CAPRATE, BETAINE, BENINCASA CERIFERA FRUIT EXTRACT, CENTELLA ASIATICA EXTRACT, O-CYMEN-5-OL, PROPANEDIOL, GLYCERETH-26, GLYCERIN, TRISODIUM ETHYLENEDIAMINE DISUCCINATE, SODIUM LACTATE, CETYLPYRIDINIUM CHLORIDE, HYDROXYACETOPHENONE, BUTYLENE GLYCOL, MELALEUCA ALTERNIFOLIA LEAF OIL, LACTIC ACID, POTASSIUM SORBATE.'}),
  item('cocoon-cleanser','Cocoon Gel bí đao rửa mặt','Cocoon','500 ml','cleanser',cocoon+'gel-bi-dao-rua-mat-500ml',441000,{
    skinTypes:['oily','combination'],concerns:['acne'],keyIngredients:['Chiết xuất bí đao','Rau má','BHA','Vitamin B3','Vitamin B5'],benefits:['Theo hãng: làm sạch bụi bẩn và dầu thừa.'],usageInstructions:'Mát-xa lượng vừa đủ trên da ướt rồi rửa sạch; sáng và tối.',warnings:['Tránh để vào mắt.']}),
  item('cocoon-toner','Cocoon Nước bí đao cân bằng da','Cocoon','310 ml','toner',cocoon+'nuoc-bi-dao-can-bang-da-310ml',299000,{
    skinTypes:['oily','combination'],concerns:['acne','dryness'],keyIngredients:['Niacinamide','Rau má','Tinh dầu tràm trà'],benefits:['Theo hãng: cân bằng da và bổ sung độ ẩm.'],
    usageInstructions:'Sau rửa mặt, thoa và vỗ nhẹ; dùng sáng và tối.',warnings:['Tránh tiếp xúc với mắt.'],ingredientStatus:'complete',
    ingredientList:'AQUA/WATER, NIACINAMIDE, PROPANEDIOL, BENINCASA CERIFERA FRUIT EXTRACT, CENTELLA ASIATICA EXTRACT, DIPOTASSIUM GLYCYRRHIZATE, BETAINE, ALLANTOIN, SODIUM HYALURONATE, GLYCERETH-26, GLYCERIN, BUTYLENE GLYCOL, SODIUM LACTATE, SODIUM GLUCONATE, MENTHYL LACTATE, ZINC PCA, LAVANDULA ANGUSTIFOLIA FLOWER OIL, ROSMARINUS OFFICINALIS LEAF OIL, MELALEUCA ALTERNIFOLIA LEAF OIL, XANTHAN GUM, HYDROXYACETOPHENONE, PENTYLENE GLYCOL, PEG-40 HYDROGENATED CASTOR OIL, BENZOIC ACID.'}),
  item('cocoon-n7','Cocoon Tinh chất bí đao N7','Cocoon','30 ml','serum',cocoon+'tinh-chat-bi-dao-n7-30ml',195000,{
    skinTypes:['oily','combination'],concerns:['acne'],keyIngredients:['Niacinamide 7%','Chiết xuất bí đao','CENTELLA CAST','Tinh dầu tràm trà'],benefits:['Theo hãng: hỗ trợ giảm bã nhờn và chăm sóc da có mụn.']}),
  item('cocoon-jelly','Cocoon Thạch bí đao','Cocoon','30 ml','moisturizer',cocoon+'thach-bi-dao-30ml',192000,{
    skinTypes:['oily','combination'],concerns:['acne','dryness'],keyIngredients:['Niacinamide','Butyl Avocadate','Chiết xuất bí đao'],benefits:['Theo hãng: bổ sung độ ẩm cho da dầu mụn.']}),
  item('cocoon-sunscreen','Cocoon Sữa chống nắng bí đao','Cocoon','50 ml','sunscreen',cocoon+'sua-chong-nang-bi-dao-50ml',432000,{
    concerns:['sun_protection'],benefits:['Theo hãng: sản phẩm chống nắng. Chưa biên soạn chi tiết màng lọc và hướng dẫn.']}),
  item('hada-acne-gel','Hada Labo Acne Care Calming Gel Cream','Hada Labo Acne Care','50 g','moisturizer',
    'https://www.watsons.vn/vi/hada-labo-gel-hada-labo-d%C6%B0%E1%BB%A1ng-%E1%BA%A9m-cho-da-m%E1%BB%A5n-nh%E1%BA%A1y-c%E1%BA%A3m-acne-care-calming-gel-cream-50g/p/BP_215197',250000,{
      concerns:['acne','dryness'],keyIngredients:['Glycerin','Tranexamic Acid','Squalane','Allantoin'],benefits:['Theo Watsons: gel dưỡng ẩm dành cho da mụn, nhạy cảm.'],
      ingredientStatus:'partial',ingredientList:'Water, Dipropylene Glycol, Glycerin, Tranexamic Acid, Caprylic/Capric Triglyceride, Butylene Glycol, Squalane, Dipotassium Glycyrrhizate, Allantoin, O-Cymen-5-Ol, Pyrus Cydonia Seed Extract (Quince Seed Extract), Dihydroxypropyl Arginine Hcl, …',
      usageInstructions:'Theo Watsons: sau làm sạch và lotion, thoa lượng vừa đủ; sáng và tối.'}),
];
