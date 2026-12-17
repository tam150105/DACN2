import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, InferSchemaType, Types } from 'mongoose';
import { ReviewSchema } from '../review/review.schema';
import { ReviewAnalysisSchema } from './review-analysis.schema';

type Counts = { aspect: string; positive: number; negative: number; neutral: number; mentioned: number };
export function addAspects(rows: Map<string, Counts>, aspects: {aspect: string; sentiment: string}[]) {
  for (const a of aspects) {
    if (!['positive', 'negative', 'neutral'].includes(a.sentiment)) continue;
    const row = rows.get(a.aspect) ?? {aspect:a.aspect, positive:0, negative:0, neutral:0, mentioned:0};
    row[a.sentiment as 'positive'|'negative'|'neutral']++; row.mentioned++; rows.set(a.aspect,row);
  }
}

@Injectable()
export class ProductAiService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private readonly logger = new Logger(ProductAiService.name);
  private readonly url = process.env.ABSA_API_URL ?? 'http://127.0.0.1:8000';
  constructor(
    @InjectModel('Review') private readonly reviews: Model<InferSchemaType<typeof ReviewSchema>>,
    @InjectModel('ReviewAnalysis') private readonly analyses: Model<InferSchemaType<typeof ReviewAnalysisSchema>>,
  ) {}
  onModuleInit() {
    if (process.env.ABSA_AUTO_ANALYZE !== 'true') return;
    void this.tick();
    this.timer = setInterval(()=>void this.tick(), 30000);
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
  async health(): Promise<{ready:boolean; model?:{id:string;name:string}; message?:string}> {
    try {
      const response = await fetch(`${this.url}/api/health`, {signal:AbortSignal.timeout(2000)});
      const body = await response.json();
      if (!response.ok || !body.ready || !body.model?.id) return {ready:false,message:'Model chưa sẵn sàng.'};
      return {ready:true,model:{id:body.model.id,name:body.model.name}};
    } catch { return {ready:false,message:'Chưa kết nối được dịch vụ BamiBERT.'}; }
  }
  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const health = await this.health();
      if (!health.ready || !health.model) return;
      const modelVersion = health.model.id;
      let processed = 0;
      for await (const review of this.reviews.find({status:'published'}).sort({updatedAt:-1}).lean().cursor()) {
        const key = {reviewId:review._id,reviewRevision:review.revision,modelVersion,taxonomyVersion:'absa-13-v1'};
        const previous = await this.analyses.findOne(key).lean();
        if (previous?.status === 'completed' || (previous?.attempts ?? 0) >= 3) continue;
        // A bounded background batch; GET requests never trigger model inference.
        const record = await this.analyses.findOneAndUpdate(key, {$set:{status:'processing',startedAt:new Date()},
          $setOnInsert:{industry:review.industry},$inc:{attempts:1}}, {upsert:true,new:true});
        if (!record) continue;
        try {
          const response = await fetch(`${this.url}/api/analyze`, {method:'POST',headers:{'Content-Type':'application/json'},
            signal:AbortSignal.timeout(90000),body:JSON.stringify({reviews:[{text:review.text,industry:review.industry}]})});
          if (!response.ok) throw new Error('Model trả lỗi phân tích.');
          const result = (await response.json()).results?.[0];
          if (result?.model?.id !== modelVersion || result.text !== review.text || result.industry !== review.industry) throw new Error('Kết quả không khớp model hoặc review.');
          record.aspects = result.predictions.map((p: {aspect:string;sentiment:string;model_probability_uncalibrated:number}) =>
            ({aspect:p.aspect,sentiment:p.sentiment,probability:p.model_probability_uncalibrated}));
          record.status = 'completed'; record.completedAt = new Date(); record.tokenCount = result.token_count;
          record.truncated = result.truncated; record.error = undefined;
          await record.save();
          this.logger.log(`Đã phân tích review ${review._id} với model ${modelVersion}`);
        } catch {
          await this.analyses.updateOne({_id:record._id},{$set:{status:'failed',error:'Không phân tích được review; kiểm tra dịch vụ AI.'}});
        }
        if (++processed >= 5) break;
      }
    } catch { this.logger.warn('Chưa cập nhật được phân tích AI.'); }
    finally { this.running = false; }
  }
  async summary(productId: Types.ObjectId) {
    const health = await this.health();
    // If the service is offline, keep the latest coherent cached model version visible.
    const latest = health.model?.id ?? (await this.analyses.aggregate([
      {$match:{status:'completed',taxonomyVersion:'absa-13-v1'}},
      {$lookup:{from:'reviews',localField:'reviewId',foreignField:'_id',as:'review'}},{$unwind:'$review'},
      {$match:{'review.productId':productId,'review.status':'published',$expr:{$eq:['$reviewRevision','$review.revision']}}},
      {$sort:{completedAt:-1}},{$limit:1},{$project:{modelVersion:1}},
    ]))[0]?.modelVersion;
    const rows = new Map<string,Counts>();
    let total = 0, analyzed = 0, demoCount = 0, failed = 0, truncated = 0;
    let updatedAt: Date | null = null;
    const cursor = this.reviews.aggregate([
      {$match:{productId,status:'published'}},
      {$lookup:{from:'reviewAnalyses',let:{id:'$_id',revision:'$revision'},pipeline:[
        {$match:{modelVersion:latest ?? '',taxonomyVersion:'absa-13-v1',$expr:{$and:[{$eq:['$reviewId','$$id']},{$eq:['$reviewRevision','$$revision']}]}}},
      ],as:'analysis'}},{$project:{provenance:1,analysis:1}},
    ]).cursor();
    for await (const review of cursor) {
      total++;
      const analysis = review.analysis[0];
      if (analysis?.status === 'failed') failed++;
      if (analysis?.status !== 'completed') continue;
      analyzed++;
      if (['seed','synthetic'].includes(review.provenance)) demoCount++;
      if (analysis.truncated) truncated++;
      if (!updatedAt || analysis.completedAt > updatedAt) updatedAt = analysis.completedAt;
      addAspects(rows,analysis.aspects);
    }
    return {connection:health,modelVersion:latest ?? null,total,analyzed,pending:total-analyzed-failed,failed,demoCount,truncated,updatedAt,
      aspects:[...rows.values()].sort((a,b)=>b.mentioned-a.mentioned)};
  }
}
