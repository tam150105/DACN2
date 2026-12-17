import { randomBytes, scryptSync } from 'node:crypto';
import { createConnection, Types } from 'mongoose';
import { mongoUri, registerModels } from '../database/models';

// Nội dung tự tạo để kiểm thử giao diện; không phải khách hàng hay giao dịch thật.
const fashion: [number,string][] = [
  [5,'Vải cotton mềm và thoáng, mặc cả ngày không bí. Giá này rất đáng mua.'],
  [5,'Áo form vừa người, đường may chắc chắn. Màu đen đẹp đúng hình.'],
  [4,'Chất vải dễ chịu, nhưng size M hơi rộng so với áo mình thường mặc.'],
  [3,'Thiết kế đơn giản, chất liệu bình thường. Giá không rẻ cũng không quá đắt.'],
  [2,'Vải khá mỏng, giặt lần đầu đã hơi xù. Mong shop cải thiện chất lượng.'],
  [1,'Giao nhầm size, nhắn shop lâu mới trả lời. Mình không hài lòng.'],
  [5,'Áo trắng dễ phối với quần jean, phong cách trẻ trung. Mặc đi học rất hợp.'],
  [4,'Giao nhanh, đóng gói gọn. Áo đẹp nhưng còn vài sợi chỉ thừa.'],
  [5,'Mình cao 1m70 mặc size L thoải mái. Vải co giãn tốt, không bị cứng.'],
  [3,'Áo mặc được, form hơi dài. Màu thực tế tối hơn ảnh một chút.'],
  [2,'Phần cổ bị dão sau vài lần giặt, vải không giữ form tốt.'],
  [5,'Shop tư vấn size nhiệt tình, nhận áo vừa vặn. Giá hợp lý với chất lượng.'],
  [4,'Kiểu dáng cơ bản dễ mặc, vải mềm. Vận chuyển hơi chậm.'],
  [3,'Không quá dày cũng không quá mỏng, chất vải ở mức trung bình.'],
  [1,'Đường may lệch và có lỗ nhỏ bên sườn áo. Chất lượng chưa tương xứng giá.'],
  [5,'Form rộng đúng ý mình, mặc với quần short rất đẹp. Sẽ mua thêm màu khác.'],
  [4,'Áo đen không bị phai sau lần giặt đầu, chất liệu khá tốt.'],
  [2,'Size L vẫn chật phần vai, bảng size chưa chính xác. Vải thì ổn.'],
  [5,'Mua lúc giảm giá nên khá hời. Vải mát, thiết kế gọn gàng, giao đúng hẹn.'],
  [3,'Shop gửi đúng mẫu, áo giống mô tả. Mình chưa thấy điểm gì nổi bật.'],
];
const beauty: [number,string][] = [
  [5,'Màu đỏ đất lên môi rất đẹp, chất son mịn và nhẹ. Bám màu tốt khoảng nửa ngày.'],
  [4,'Son hồng đất tự nhiên, dễ dùng hằng ngày. Ăn uống thì trôi một chút.'],
  [3,'Màu son bình thường, chất son không quá khô cũng không quá dưỡng.'],
  [2,'Màu thực tế đậm hơn ảnh, son hơi bột và làm lộ vân môi.'],
  [1,'Mùi son nồng khó chịu, chất son khô. Mình không thích trải nghiệm này.'],
  [5,'Đóng gói cẩn thận, hộp nguyên vẹn. Giao nhanh hơn dự kiến.'],
  [5,'Chất son mềm mượt, tán dễ và không nặng môi. Màu lên chuẩn.'],
  [4,'Màu đẹp nhưng độ bám chỉ ở mức vừa, uống nước vẫn dính lên thành cốc.'],
  [2,'Son trôi nhanh sau khi ăn, phải thoa lại nhiều lần. Giá hơi cao.'],
  [5,'Mua trong đợt khuyến mãi rất hợp túi tiền. Son thơm nhẹ, màu đỏ đất dễ dùng.'],
  [3,'Mùi nhẹ, không khó chịu. Độ bám màu trung bình, chất son dùng được.'],
  [4,'Giao hơi lâu nhưng shop bọc nhiều lớp chống sốc. Son không bị gãy.'],
  [1,'Hộp móp, nắp son lỏng, đóng gói sơ sài. Mình khá thất vọng.'],
  [5,'Son giữ màu tốt, cuối ngày vẫn còn lớp màu nhẹ. Chất son không bị vón.'],
  [4,'Hồng đất hợp trang điểm nhẹ, chất son mịn. Mùi hơi ngọt với mình.'],
  [2,'Chất son khô sau vài giờ, màu loang khi thoa lại. Cần dưỡng môi trước.'],
  [5,'Giao đúng màu đã chọn, đóng gói đẹp. Giá phù hợp để mua làm quà.'],
  [3,'Giá ở mức trung bình, bao bì đơn giản. Màu lên gần giống hình.'],
  [4,'Màu đỏ đất tôn da, mùi dễ chịu. Son bám tốt nhưng hơi khó tẩy.'],
  [5,'Đã thử cả hai màu, đều dễ tán và mượt môi. Shop gửi hàng nhanh, hộp chắc chắn.'],
];
const id = (value: number) => new Types.ObjectId(value.toString(16).padStart(24,'0'));
async function main() {
  const connection = await createConnection(mongoUri(),{serverSelectionTimeoutMS:5000,autoIndex:false}).asPromise();
  try {
    if (connection.name !== 'dacn2_demo') throw new Error('Chỉ được thêm vào dacn2_demo.');
    const m = registerModels(connection);
    if (!await m.Shop.exists({_id:id(3)}) || await m.Product.countDocuments({_id:{$in:[id(6),id(7)]}}) !== 2)
      throw new Error('Chạy db:seed để tạo đủ sản phẩm demo trước.');
    const salt = randomBytes(16).toString('hex');
    const passwordHash = `scrypt:${salt}:${scryptSync(randomBytes(32),salt,64).toString('hex')}`;
    let added = 0;
    for (const [index,[rating,text]] of [...fashion,...beauty].entries()) {
      const isFashion = index < fashion.length;
      const buyerId=id(0x1000+index),orderId=id(0x2000+index),orderItemId=id(0x3000+index),reviewId=id(0x4000+index);
      const productId=id(isFashion?6:7),variantId=id(isFashion?(index%2?0x62:0x61):(index%2?0x72:0x71));
      const product = await m.Product.findById(productId).lean();
      const variant = product?.variants.find(v=>v._id.equals(variantId));
      if (!product || !variant) throw new Error('Thiếu phân loại demo.');
      const at = new Date(Date.now() - (40-index)*3600000);
      const fixtures = [
        [m.User,{_id:buyerId,email:`review-demo-${index+1}@example.invalid`,displayName:`Người mua demo ${index+1}`,passwordHash,roles:['buyer']}],
        [m.Order,{_id:orderId,orderNumber:`DEMO-REVIEWS-${String(index+1).padStart(3,'0')}`,buyerId,shopId:id(3),
          items:[{_id:orderItemId,productId,variantId,productName:product.name,sku:variant.sku,options:variant.options,unitPrice:variant.price,quantity:1,lineTotal:variant.price}],
          shippingAddress:{recipient:'Người mua giả lập',phone:'0000000000',line:'Địa chỉ kiểm thử',ward:'Phường demo',province:'Đà Nẵng'},
          subtotal:variant.price,total:variant.price,payment:{method:'sandbox',status:'paid',paidAt:at},
          status:'completed',statusHistory:[{status:'completed',at}]}],
        [m.Review,{_id:reviewId,buyerId,shopId:id(3),productId,variantId,orderId,orderItemId,industry:product.industry,
          rating,text,provenance:'synthetic',status:'published'}],
      ] as const;
      for (const [model,data] of fixtures) {
        const doc = new model(data); await doc.validate();
        const raw = doc.toObject();
        const result = await model.collection.updateOne({_id:raw._id},{$setOnInsert:{...raw,createdAt:at,updatedAt:at,__v:0}},{upsert:true});
        if (model === m.Review) added += result.upsertedCount;
      }
    }
    console.log(`Đã thêm ${added} review tự tạo: 20 áo thun + 20 son môi. Chạy lại không tạo trùng; không thay stock hay review cũ.`);
  } finally { await connection.close(); }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
