import { ChangeEvent, DragEvent, FormEvent, Fragment, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle,
  FloppyDisk,
  Image as ImageIcon,
  MagnifyingGlass,
  Package,
  PencilSimple,
  Plus,
  ShieldCheck,
  ShieldWarning,
  Star,
  Trash,
  UploadSimple,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  CATEGORY_LABELS,
  CategoryTreeNodeDto,
  fetchPublicCategories,
  formatVnd,
  ProductCategory,
  PublicProductDto,
  resolveProductSkuShield,
  TargetGender,
} from '../../services/catalogApi';
import {
  createSellerProduct,
  quickUpdateSellerProduct,
  SellerProductDto,
  SellerSkuDto,
  updateSellerProduct,
  uploadSellerMedia,
} from '../../services/sellerApi';
import { ProductQuickFilter } from './SellerTypes';
import { SnapPrefillPayload } from '../../components/seller/SellerAiAssistantDrawer';

interface SellerProductsTabProps {
  token: string;
  products: SellerProductDto[];
  initialFilter: ProductQuickFilter;
  openNewFormSignal: number;
  openListSignal?: number;
  aiSnapPrefill?: SnapPrefillPayload | null;
  onConsumeAiPrefill?: () => void;
  onCreatingNewChange?: (isCreatingNew: boolean) => void;
  onRefreshProducts: () => Promise<void>;
}

interface VariantDraft {
  id?: string;
  skuCode: string;
  color: string;
  sizeOrType: string;
  sellingPrice: string;
  stock: string;
}

const FILTER_TABS: Array<{ value: ProductQuickFilter; label: string }> = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'ACTIVE', label: 'Đang bán' },
  { value: 'OUT_OF_STOCK', label: 'Hết hàng' },
  { value: 'INACTIVE', label: 'Đã ẩn' },
  { value: 'WARNING_SHIELD', label: 'Dính Khiên Vàng' },
];

const EMPTY_VARIANT_DRAFT = (): VariantDraft => ({
  skuCode: '',
  color: 'Đen',
  sizeOrType: 'M',
  sellingPrice: '249000',
  stock: '20',
});

function toPublicShape(p: SellerProductDto): PublicProductDto {
  return {
    id: p.id,
    shopId: p.shopId,
    shopName: p.shopName,
    category: p.category,
    targetGender: p.targetGender,
    subCategory: p.subCategory ?? undefined,
    name: p.name,
    description: p.description,
    images: p.images,
    weightGrams: p.weightGrams,
    policyAndPromotions: p.policyAndPromotions,
    reviewSummary: p.reviewSummary,
    variants: p.variants.map((v, i) => ({
      id: v.id ?? `${p.id}-sku-${i}`,
      skuCode: v.skuCode,
      attributes: v.attributes,
      sellingPrice: v.sellingPrice,
      stock: v.stock,
    })),
  };
}

export function SellerProductsTab({
  token,
  products,
  initialFilter,
  openNewFormSignal,
  openListSignal = 0,
  aiSnapPrefill,
  onConsumeAiPrefill,
  onCreatingNewChange,
  onRefreshProducts,
}: SellerProductsTabProps) {
  const [filterTab, setFilterTab] = useState<ProductQuickFilter>(initialFilter);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'form'>('list');
  const [editingProduct, setEditingProduct] = useState<SellerProductDto | null>(null);

  const [categoryTree, setCategoryTree] = useState<CategoryTreeNodeDto[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [quickEditId, setQuickEditId] = useState<string | null>(null);
  const [quickVariants, setQuickVariants] = useState<
    Array<{ id: string; skuCode: string; sellingPrice: string; stock: string }>
  >([]);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  // Full Product Form State (`D-046`)
  const [rootSlug, setRootSlug] = useState('thoi-trang-nam');
  const [subCategory, setSubCategory] = useState('Áo');
  const [aiCategory, setAiCategory] = useState<ProductCategory>('FASHION');
  const [targetGender, setTargetGender] = useState<TargetGender>('MALE');
  const [prodName, setProdName] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodStatus, setProdStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [weightGrams, setWeightGrams] = useState('250');
  const [lengthCm, setLengthCm] = useState('24');
  const [widthCm, setWidthCm] = useState('18');
  const [heightCm, setHeightCm] = useState('5');
  const [images, setImages] = useState<string[]>([]);
  const [manualImageUrl, setManualImageUrl] = useState('');
  const [uploadingImages, setUploadingImages] = useState(false);
  const [dragOverR2, setDragOverR2] = useState(false);
  const [savingForm, setSavingForm] = useState(false);
  const [variantDrafts, setVariantDrafts] = useState<VariantDraft[]>([
    EMPTY_VARIANT_DRAFT(),
  ]);

  // Quick color × size generator helper inputs
  const [genColors, setGenColors] = useState('Đen, Trắng');
  const [genSizes, setGenSizes] = useState('M, L');

  useEffect(() => {
    setFilterTab(initialFilter);
    setViewMode('list');
  }, [initialFilter, openListSignal]);

  useEffect(() => {
    if (openNewFormSignal > 0) {
      openCreateForm();
    }
  }, [openNewFormSignal]);

  useEffect(() => {
    if (!aiSnapPrefill) return;
    const { draft, uploadedImageUrls } = aiSnapPrefill;
    setEditingProduct(null);
    setAiCategory(draft.category);
    setTargetGender(draft.targetGender);
    setRootSlug(
      draft.category !== 'FASHION'
        ? 'sac-dep'
        : draft.targetGender === 'FEMALE'
          ? 'thoi-trang-nu'
          : 'thoi-trang-nam',
    );
    setSubCategory(draft.subCategory || 'Áo');
    setProdName(draft.name);
    setProdDesc(draft.description);
    setProdStatus('ACTIVE');
    setWeightGrams(String(draft.weightGrams || 250));
    setLengthCm(String(draft.packageDimensions?.lengthCm || 28));
    setWidthCm(String(draft.packageDimensions?.widthCm || 22));
    setHeightCm(String(draft.packageDimensions?.heightCm || 5));
    setImages(uploadedImageUrls);
    if (draft.suggestedVariants && draft.suggestedVariants.length > 0) {
      setVariantDrafts(
        draft.suggestedVariants.map((v) => {
          const vals = Object.values(v.attributes ?? {});
          return {
            skuCode: v.skuCode,
            color: vals[0] ?? 'Tiêu chuẩn',
            sizeOrType: vals[1] ?? 'M',
            sellingPrice: String(v.sellingPrice),
            stock: String(v.stock),
          };
        }),
      );
    } else {
      setVariantDrafts([EMPTY_VARIANT_DRAFT()]);
    }
    setFeedback({
      type: 'ok',
      text: 'Trợ lý Gian hàng đã điền sẵn tên sản phẩm, mô tả, gợi ý giá và các phân loại! Bạn kiểm tra lại và bấm Lưu nhé.',
    });
    setViewMode('form');
    onConsumeAiPrefill?.();
  }, [aiSnapPrefill, onConsumeAiPrefill]);

  useEffect(() => {
    onCreatingNewChange?.(viewMode === 'form' && editingProduct === null);
  }, [viewMode, editingProduct, onCreatingNewChange]);

  useEffect(() => {
    void fetchPublicCategories().then((tree) => {
      setCategoryTree(tree);
    });
  }, []);

  const currentRootNode = useMemo(
    () => categoryTree.find((n) => n.slug === rootSlug) ?? categoryTree[0] ?? null,
    [categoryTree, rootSlug],
  );

  const filterCounts = useMemo(() => {
    const counts: Record<ProductQuickFilter, number> = {
      ALL: products.length,
      ACTIVE: 0,
      OUT_OF_STOCK: 0,
      INACTIVE: 0,
      WARNING_SHIELD: 0,
    };
    for (const p of products) {
      const totalStock = p.variants.reduce((s, v) => s + v.stock, 0);
      if (p.status === 'ACTIVE') counts.ACTIVE += 1;
      if (p.status === 'INACTIVE') counts.INACTIVE += 1;
      if (totalStock === 0) counts.OUT_OF_STOCK += 1;
      const shield = resolveProductSkuShield(toPublicShape(p));
      if (shield.status === 'WARNING') counts.WARNING_SHIELD += 1;
    }
    return counts;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const totalStock = p.variants.reduce((s, v) => s + v.stock, 0);
      if (filterTab === 'ACTIVE' && p.status !== 'ACTIVE') return false;
      if (filterTab === 'INACTIVE' && p.status !== 'INACTIVE') return false;
      if (filterTab === 'OUT_OF_STOCK' && totalStock > 0) return false;
      if (filterTab === 'WARNING_SHIELD') {
        const shield = resolveProductSkuShield(toPublicShape(p));
        if (shield.status !== 'WARNING') return false;
      }

      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.subCategory ?? '').toLowerCase().includes(q) ||
        p.variants.some((v) => v.skuCode.toLowerCase().includes(q))
      );
    });
  }, [products, filterTab, searchQuery]);

  function openCreateForm() {
    setEditingProduct(null);
    setRootSlug('thoi-trang-nam');
    setSubCategory('Áo');
    setAiCategory('FASHION');
    setTargetGender('MALE');
    setProdName('');
    setProdDesc('');
    setProdStatus('ACTIVE');
    setWeightGrams('250');
    setLengthCm('24');
    setWidthCm('18');
    setHeightCm('5');
    setImages([]);
    setVariantDrafts([EMPTY_VARIANT_DRAFT()]);
    setFeedback(null);
    setViewMode('form');
  }

  function openEditForm(product: SellerProductDto) {
    setEditingProduct(product);
    setAiCategory(product.category);
    setTargetGender(product.targetGender ?? 'UNISEX');

    const matchingNode = categoryTree.find((n) => {
      if (product.category !== 'FASHION') return n.slug === 'sac-dep';
      return product.targetGender === 'FEMALE'
        ? n.slug === 'thoi-trang-nu'
        : n.slug === 'thoi-trang-nam';
    });
    setRootSlug(matchingNode?.slug ?? 'thoi-trang-nam');
    setSubCategory(
      product.subCategory ?? matchingNode?.subCategories[0]?.name ?? 'Áo',
    );

    setProdName(product.name);
    setProdDesc(product.description);
    setProdStatus(product.status);
    setWeightGrams(String(product.weightGrams ?? 250));
    setLengthCm(String(product.packageDimensions?.lengthCm ?? 24));
    setWidthCm(String(product.packageDimensions?.widthCm ?? 18));
    setHeightCm(String(product.packageDimensions?.heightCm ?? 5));
    setImages(product.images ?? []);

    setVariantDrafts(
      product.variants.map((v) => {
        const entries = Object.entries(v.attributes ?? {});
        return {
          id: v.id,
          skuCode: v.skuCode,
          color: entries[0]?.[1] ?? 'Tiêu chuẩn',
          sizeOrType: entries[1]?.[1] ?? 'M',
          sellingPrice: String(v.sellingPrice),
          stock: String(v.stock),
        };
      }),
    );
    setFeedback(null);
    setViewMode('form');
  }

  function handleRootCategoryChange(nextSlug: string) {
    setRootSlug(nextSlug);
    const node = categoryTree.find((n) => n.slug === nextSlug);
    if (!node) return;
    setTargetGender(node.targetGender);
    setAiCategory(node.aiCategory);
    if (node.subCategories.length > 0) {
      setSubCategory(node.subCategories[0].name);
    }
  }

  async function uploadR2Files(files: File[]) {
    if (files.length === 0) return;

    setUploadingImages(true);
    setFeedback(null);
    const uploadedUrls: string[] = [];
    const errs: string[] = [];

    for (const file of files.slice(0, 6)) {
      try {
        const res = await uploadSellerMedia(token, file, 'products');
        uploadedUrls.push(res.url);
      } catch (err) {
        errs.push(
          `${file.name}: ${err instanceof Error ? err.message : 'Lỗi upload'}`,
        );
      }
    }

    if (uploadedUrls.length > 0) {
      setImages((prev) => [...prev, ...uploadedUrls].slice(0, 8));
      setFeedback({
        type: 'ok',
        text: `Đã tải lên thành công ${uploadedUrls.length} ảnh sản phẩm.`,
      });
    } else if (errs.length > 0) {
      setFeedback({ type: 'err', text: errs[0] });
    }
    setUploadingImages(false);
  }

  async function handleR2FilesSelected(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    await uploadR2Files(files);
  }

  function handleR2DragOver(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    if (!uploadingImages) {
      setDragOverR2(true);
    }
  }

  function handleR2DragLeave() {
    setDragOverR2(false);
  }

  async function handleR2Drop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragOverR2(false);
    if (uploadingImages) return;
    const files = Array.from(e.dataTransfer.files ?? []);
    await uploadR2Files(files);
  }

  function handleGenerateSkuMatrix() {
    const colors = genColors
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const sizes = genSizes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (colors.length === 0 || sizes.length === 0) return;

    const basePrefix = (prodName || 'SKU')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '')
      .slice(0, 6);

    const next: VariantDraft[] = [];
    for (const c of colors.slice(0, 5)) {
      for (const s of sizes.slice(0, 5)) {
        const codePart = `${c.slice(0, 3)}-${s}`.toUpperCase().replace(/\s+/g, '');
        next.push({
          skuCode: `${basePrefix || 'DACN'}-${codePart}`,
          color: c,
          sizeOrType: s,
          sellingPrice: variantDrafts[0]?.sellingPrice || '249000',
          stock: variantDrafts[0]?.stock || '25',
        });
      }
    }
    setVariantDrafts(next);
  }

  async function handleSaveProductForm(e: FormEvent) {
    e.preventDefault();
    setSavingForm(true);
    setFeedback(null);

    try {
      const parsedVariants: SellerSkuDto[] = variantDrafts.map((v, idx) => {
        const attributes: Record<string, string> =
          aiCategory === 'FASHION'
            ? { color: v.color || 'Tiêu chuẩn', size: v.sizeOrType || 'FreeSize' }
            : aiCategory === 'LIPSTICK'
              ? { shade: v.color || 'Đỏ đất', weight: v.sizeOrType || '4.5g' }
              : { skinType: v.color || 'Mọi loại da', volume: v.sizeOrType || '50ml' };
        return {
          ...(v.id ? { id: v.id } : {}),
          skuCode:
            v.skuCode.trim() ||
            `SKU-${Date.now().toString().slice(-4)}-${idx + 1}`,
          attributes,
          sellingPrice: Math.max(1000, Number(v.sellingPrice) || 1000),
          stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
        };
      });

      const rootName = currentRootNode?.name ?? 'Thời Trang Nam';
      const categoryPath = [rootName, subCategory].filter(Boolean);
      const payload = {
        category: aiCategory,
        targetGender,
        subCategory,
        categoryPath,
        name: prodName.trim(),
        description: prodDesc.trim(),
        images,
        weightGrams: Math.max(50, Math.floor(Number(weightGrams) || 200)),
        packageDimensions: {
          lengthCm: Math.max(1, Number(lengthCm) || 20),
          widthCm: Math.max(1, Number(widthCm) || 15),
          heightCm: Math.max(1, Number(heightCm) || 5),
        },
        status: prodStatus,
        variants: parsedVariants,
      };

      if (editingProduct) {
        await updateSellerProduct(token, editingProduct.id, {
          ...payload,
          version: editingProduct.version,
        });
        setFeedback({
          type: 'ok',
          text: `Đã cập nhật sản phẩm "${payload.name}" lên Catalog.`,
        });
      } else {
        await createSellerProduct(token, payload);
        setFeedback({
          type: 'ok',
          text: `Đã đăng sản phẩm mới "${payload.name}" lên gian hàng!`,
        });
      }

      await onRefreshProducts();
      setViewMode('list');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lưu sản phẩm thất bại.',
      });
    } finally {
      setSavingForm(false);
    }
  }

  async function handleToggleActiveStatus(product: SellerProductDto) {
    setBusyId(product.id);
    setFeedback(null);
    const nextStatus = product.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await quickUpdateSellerProduct(
        token,
        product.id,
        { status: nextStatus },
        product,
      );
      await onRefreshProducts();
      setFeedback({
        type: 'ok',
        text:
          nextStatus === 'ACTIVE'
            ? `Đã bật hiển thị "${product.name}" cho người mua.`
            : `Đã chuyển "${product.name}" sang trạng thái Đã ẩn.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không đổi được trạng thái sản phẩm.',
      });
    } finally {
      setBusyId(null);
    }
  }

  function startQuickEdit(product: SellerProductDto) {
    if (quickEditId === product.id) {
      setQuickEditId(null);
      return;
    }
    setQuickEditId(product.id);
    setQuickVariants(
      product.variants.map((v, idx) => ({
        id: v.id ?? `${product.id}-${idx}`,
        skuCode: v.skuCode,
        sellingPrice: String(v.sellingPrice),
        stock: String(v.stock),
      })),
    );
  }

  async function saveQuickEdit(product: SellerProductDto) {
    setBusyId(product.id);
    setFeedback(null);
    try {
      await quickUpdateSellerProduct(
        token,
        product.id,
        {
          variants: quickVariants.map((qv) => ({
            id: qv.id,
            sellingPrice: Math.max(1000, Number(qv.sellingPrice) || 1000),
            stock: Math.max(0, Math.floor(Number(qv.stock) || 0)),
          })),
        },
        product,
      );
      setQuickEditId(null);
      await onRefreshProducts();
      setFeedback({
        type: 'ok',
        text: `Đã lưu nhanh giá & tồn kho cho "${product.name}".`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lưu sửa nhanh thất bại.',
      });
    } finally {
      setBusyId(null);
    }
  }

  if (viewMode === 'form') {
    return (
      <div className="sc-stack-col">
        <div className="sc-form-topbar">
          <button
            type="button"
            className="seller-refresh-btn"
            onClick={() => setViewMode('list')}
          >
            <ArrowLeft size={15} weight="bold" /> Quay lại danh sách SP
          </button>
          <h2>
            {editingProduct
              ? `Chỉnh sửa: ${editingProduct.name}`
              : 'Đăng Sản Phẩm Mới (Upload R2 & Phân Loại 3 Cấp)'}
          </h2>
        </div>

        {feedback && (
          <div
            className={`sc-alert ${feedback.type === 'ok' ? 'is-ok' : 'is-err'}`}
            role="status"
          >
            {feedback.type === 'ok' ? (
              <CheckCircle size={17} weight="fill" />
            ) : (
              <WarningCircle size={17} weight="fill" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSaveProductForm(e)} className="sc-stack-col">
          {/* Section 1: Media Upload */}
          <section className="sc-panel">
            <div className="sc-panel-head">
              <div>
                <h3>1. Hình ảnh Sản phẩm</h3>
                <p>
                  Tải tối đa 8 ảnh JPG/PNG/WebP (&le; 5MB). Ảnh đầu tiên sẽ làm ảnh đại diện
                  cho sản phẩm.
                </p>
              </div>
            </div>

            <div className="sc-r2-uploader">
              <label
                className={`sc-r2-drop-btn ${dragOverR2 ? 'is-drag-over' : ''}`}
                onDragOver={handleR2DragOver}
                onDragLeave={handleR2DragLeave}
                onDrop={(e) => void handleR2Drop(e)}
              >
                <UploadSimple size={20} weight="bold" />
                <span>
                  {uploadingImages
                    ? 'Đang tải ảnh lên...'
                    : dragOverR2
                      ? 'Thả ảnh vào đây để tải lên'
                      : 'Kéo thả ảnh vào đây hoặc bấm chọn nhiều ảnh từ máy'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={uploadingImages}
                  onChange={(e) => void handleR2FilesSelected(e)}
                  className="sr-only"
                />
              </label>

              <div className="sc-r2-url-row">
                <input
                  type="url"
                  className="sc-input"
                  placeholder="Hoặc dán liên kết ảnh trực tiếp..."
                  value={manualImageUrl}
                  onChange={(e) => setManualImageUrl(e.target.value)}
                />
                <button
                  type="button"
                  className="seller-refresh-btn"
                  onClick={() => {
                    if (!manualImageUrl.trim()) return;
                    setImages((prev) => [...prev, manualImageUrl.trim()].slice(0, 8));
                    setManualImageUrl('');
                  }}
                >
                  <Plus size={14} weight="bold" /> Thêm URL
                </button>
              </div>
            </div>

            {images.length > 0 && (
              <div className="sc-r2-gallery">
                {images.map((url, idx) => (
                  <div key={`${url}-${idx}`} className="sc-r2-thumb-card">
                    <img src={url} alt={`Ảnh SP ${idx + 1}`} />
                    {idx === 0 && <span className="sc-r2-cover-tag">Ảnh bìa</span>}
                    <div className="sc-r2-thumb-actions">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setImages((prev) => {
                              const picked = prev[idx];
                              return [picked, ...prev.filter((_, i) => i !== idx)];
                            })
                          }
                        >
                          Đặt bìa
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setImages((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Xóa ảnh"
                      >
                        <X size={13} weight="bold" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Section 2: Basic Info & 3-Level Taxonomy */}
          <section className="sc-panel">
            <div className="sc-panel-head">
              <div>
                <h3>2. Thông tin cơ bản &amp; Danh mục Shopee 3 cấp</h3>
                <p>Phân loại chuẩn theo Ngành / Giới tính / Danh mục con</p>
              </div>
            </div>

            <div className="sc-form-grid">
              <div className="sc-field is-full">
                <label htmlFor="sp-name">Tên sản phẩm *</label>
                <input
                  id="sp-name"
                  required
                  className="sc-input"
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="VD: Áo Thun Nam Cotton Compact Coolmate Form Regular"
                />
              </div>

              <div className="sc-field">
                <label htmlFor="sp-root-cat">Ngành hàng Shopee (Cấp 1)</label>
                <select
                  id="sp-root-cat"
                  className="sc-input"
                  value={rootSlug}
                  onChange={(e) => handleRootCategoryChange(e.target.value)}
                >
                  {categoryTree.length > 0 ? (
                    categoryTree.map((node) => (
                      <option key={node.slug} value={node.slug}>
                        {node.name}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="thoi-trang-nam">Thời Trang Nam</option>
                      <option value="thoi-trang-nu">Thời Trang Nữ</option>
                      <option value="sac-dep">Sắc Đẹp</option>
                    </>
                  )}
                </select>
              </div>

              <div className="sc-field">
                <label htmlFor="sp-sub-cat">Danh mục chi tiết (Cấp 2)</label>
                {currentRootNode && currentRootNode.subCategories.length > 0 ? (
                  <select
                    id="sp-sub-cat"
                    className="sc-input"
                    value={subCategory}
                    onChange={(e) => setSubCategory(e.target.value)}
                  >
                    {currentRootNode.subCategories.map((sub) => (
                      <option key={sub.slug} value={sub.name}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="sp-sub-cat"
                    className="sc-input"
                    value={subCategory}
                    onChange={(e) => setSubCategory(e.target.value)}
                    placeholder="Áo, Quần Jeans, Chăm sóc da..."
                  />
                )}
              </div>

              <div className="sc-field">
                <label htmlFor="sp-ai-cat">Nhóm sản phẩm</label>
                <select
                  id="sp-ai-cat"
                  className="sc-input"
                  value={aiCategory}
                  onChange={(e) => setAiCategory(e.target.value as ProductCategory)}
                >
                  <option value="FASHION">Thời trang</option>
                  <option value="LIPSTICK">Son môi</option>
                  <option value="SKINCARE">Chăm sóc da</option>
                </select>
              </div>

              <div className="sc-field">
                <label htmlFor="sp-gender">Giới tính đối tượng</label>
                <select
                  id="sp-gender"
                  className="sc-input"
                  value={targetGender}
                  onChange={(e) => setTargetGender(e.target.value as TargetGender)}
                >
                  <option value="MALE">Nam</option>
                  <option value="FEMALE">Nữ</option>
                  <option value="UNISEX">Unisex (Nam &amp; Nữ)</option>
                </select>
              </div>

              <div className="sc-field">
                <label htmlFor="sp-status">Trạng thái hiển thị</label>
                <select
                  id="sp-status"
                  className="sc-input"
                  value={prodStatus}
                  onChange={(e) =>
                    setProdStatus(e.target.value as 'ACTIVE' | 'INACTIVE')
                  }
                >
                  <option value="ACTIVE">Đang bán (Hiển thị với khách)</option>
                  <option value="INACTIVE">Đã ẩn (Tạm ngừng bán)</option>
                </select>
              </div>

              <div className="sc-field is-full">
                <label htmlFor="sp-desc">Mô tả chi tiết sản phẩm *</label>
                <textarea
                  id="sp-desc"
                  required
                  rows={3}
                  className="sc-textarea"
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  placeholder="Chất liệu, form dáng, hướng dẫn bảo quản / sử dụng..."
                />
              </div>
            </div>
          </section>

          {/* Section 3: Weight, Package Dimensions & SKU Matrix */}
          <section className="sc-panel">
            <div className="sc-panel-head">
              <div>
                <h3>3. Đóng gói Vận chuyển &amp; Phân loại hàng</h3>
                <p>Khối lượng tính bằng gram dùng để ước tính phí giao hàng chính xác</p>
              </div>
            </div>

            <div className="sc-form-grid is-4cols">
              <div className="sc-field">
                <label htmlFor="sp-weight">Khối lượng (gram)</label>
                <input
                  id="sp-weight"
                  type="number"
                  min={50}
                  className="sc-input"
                  value={weightGrams}
                  onChange={(e) => setWeightGrams(e.target.value)}
                />
              </div>
              <div className="sc-field">
                <label htmlFor="sp-len">Dài (cm)</label>
                <input
                  id="sp-len"
                  type="number"
                  min={1}
                  className="sc-input"
                  value={lengthCm}
                  onChange={(e) => setLengthCm(e.target.value)}
                />
              </div>
              <div className="sc-field">
                <label htmlFor="sp-wid">Rộng (cm)</label>
                <input
                  id="sp-wid"
                  type="number"
                  min={1}
                  className="sc-input"
                  value={widthCm}
                  onChange={(e) => setWidthCm(e.target.value)}
                />
              </div>
              <div className="sc-field">
                <label htmlFor="sp-hei">Cao (cm)</label>
                <input
                  id="sp-hei"
                  type="number"
                  min={1}
                  className="sc-input"
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                />
              </div>
            </div>

            {/* Quick SKU Matrix Generator */}
            <div className="sc-sku-gen-box">
              <strong>Tạo nhanh ma trận Màu / Loại × Size:</strong>
              <input
                className="sc-input"
                value={genColors}
                onChange={(e) => setGenColors(e.target.value)}
                placeholder="Màu sắc cách nhau dấu phẩy (VD: Đen, Trắng)"
              />
              <input
                className="sc-input"
                value={genSizes}
                onChange={(e) => setGenSizes(e.target.value)}
                placeholder="Size / Dung tích (VD: M, L, XL)"
              />
              <button
                type="button"
                className="seller-btn-dark"
                onClick={handleGenerateSkuMatrix}
              >
                <Plus size={14} weight="bold" /> Sinh bảng SKU
              </button>
            </div>

            <div className="sc-table-scroll">
              <table className="sc-table">
                <thead>
                  <tr>
                    <th>Mã SKU</th>
                    <th>
                      {aiCategory === 'FASHION'
                        ? 'Màu sắc'
                        : aiCategory === 'LIPSTICK'
                          ? 'Tông màu'
                          : 'Loại da'}
                    </th>
                    <th>
                      {aiCategory === 'FASHION' ? 'Kích cỡ' : 'Dung tích / Trọng lượng'}
                    </th>
                    <th>Giá bán (₫)</th>
                    <th>Tồn kho</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {variantDrafts.map((v, idx) => (
                    <tr key={idx}>
                      <td>
                        <input
                          required
                          className="sc-input is-sm"
                          value={v.skuCode}
                          onChange={(e) =>
                            setVariantDrafts((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, skuCode: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="SKU-01"
                        />
                      </td>
                      <td>
                        <input
                          className="sc-input is-sm"
                          value={v.color}
                          onChange={(e) =>
                            setVariantDrafts((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, color: e.target.value } : item,
                              ),
                            )
                          }
                        />
                      </td>
                      <td>
                        <input
                          className="sc-input is-sm"
                          value={v.sizeOrType}
                          onChange={(e) =>
                            setVariantDrafts((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, sizeOrType: e.target.value }
                                  : item,
                              ),
                            )
                          }
                        />
                      </td>
                      <td>
                        <input
                          required
                          type="number"
                          min={1000}
                          className="sc-input is-sm"
                          value={v.sellingPrice}
                          onChange={(e) =>
                            setVariantDrafts((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, sellingPrice: e.target.value }
                                  : item,
                              ),
                            )
                          }
                        />
                      </td>
                      <td>
                        <input
                          required
                          type="number"
                          min={0}
                          className="sc-input is-sm"
                          value={v.stock}
                          onChange={(e) =>
                            setVariantDrafts((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, stock: e.target.value } : item,
                              ),
                            )
                          }
                        />
                      </td>
                      <td>
                        {variantDrafts.length > 1 && (
                          <button
                            type="button"
                            className="sc-icon-danger-btn"
                            aria-label="Xóa dòng SKU"
                            onClick={() =>
                              setVariantDrafts((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                          >
                            <Trash size={14} weight="bold" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="sc-form-footer-bar">
              <button
                type="button"
                className="seller-refresh-btn"
                onClick={() =>
                  setVariantDrafts((prev) => [...prev, EMPTY_VARIANT_DRAFT()])
                }
              >
                <Plus size={14} weight="bold" /> Thêm 1 phân loại SKU
              </button>

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  className="seller-refresh-btn"
                  onClick={() => setViewMode('list')}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="seller-btn-primary"
                >
                  <FloppyDisk size={16} weight="bold" />
                  {savingForm
                    ? 'Đang lưu...'
                    : editingProduct
                      ? 'Lưu thay đổi Sản phẩm'
                      : 'Đăng bán Sản phẩm ngay'}
                </button>
              </div>
            </div>
          </section>
        </form>
      </div>
    );
  }

  return (
    <div className="sc-stack-col">
      {feedback && (
        <div
          className={`sc-alert ${feedback.type === 'ok' ? 'is-ok' : 'is-err'}`}
          role="status"
        >
          {feedback.type === 'ok' ? (
            <CheckCircle size={17} weight="fill" />
          ) : (
            <WarningCircle size={17} weight="fill" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Toolbar: Status Tabs + Search + Create CTA */}
      <div className="seller-orders-toolbar">
        <div className="seller-filter-pills">
          {FILTER_TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              className={`seller-filter-pill ${filterTab === t.value ? 'is-active' : ''}`}
              onClick={() => setFilterTab(t.value)}
            >
              <span>{t.label}</span>
              <span className="seller-filter-count">{filterCounts[t.value]}</span>
            </button>
          ))}
        </div>

        <div className="seller-toolbar-right">
          <div className="seller-search-box">
            <MagnifyingGlass size={15} weight="bold" />
            <input
              type="search"
              className="seller-search-input"
              placeholder="Tìm tên SP, mã SKU, danh mục..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <button
            type="button"
            className="seller-btn-primary"
            onClick={openCreateForm}
          >
            <Plus size={15} weight="bold" /> Thêm sản phẩm mới
          </button>
        </div>
      </div>

      {/* Shopee Product Table */}
      <section className="sc-panel">
        {filteredProducts.length === 0 ? (
          <div className="sc-empty-box">
            <Package size={36} weight="duotone" />
            <strong>Không có sản phẩm khớp bộ lọc</strong>
            <p>Thử đổi bộ lọc khác hoặc bấm “Thêm sản phẩm mới” để đăng lên R2.</p>
          </div>
        ) : (
          <div className="sc-table-scroll">
            <table className="sc-table sc-products-table">
              <thead>
                <tr>
                  <th>Sản phẩm</th>
                  <th>Danh mục &amp; Phân loại</th>
                  <th>Giá bán</th>
                  <th>Tổng kho</th>
                  <th>Khiên SKU</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((p) => {
                  const prices = p.variants.map((v) => v.sellingPrice);
                  const minP = prices.length > 0 ? Math.min(...prices) : 0;
                  const maxP = prices.length > 0 ? Math.max(...prices) : 0;
                  const totalStock = p.variants.reduce((s, v) => s + v.stock, 0);
                  const shield = resolveProductSkuShield(toPublicShape(p));
                  const isBusy = busyId === p.id;
                  const isQuickEditing = quickEditId === p.id;

                  return (
                    <Fragment key={p.id}>
                      <tr>
                        <td>
                          <div className="sc-prod-cell">
                            {p.images?.[0] ? (
                              <img
                                src={p.images[0]}
                                alt={p.name}
                                className="sc-prod-thumb"
                              />
                            ) : (
                              <div className="sc-prod-thumb is-empty">
                                <ImageIcon size={18} />
                              </div>
                            )}
                            <div>
                              <strong className="sc-prod-name">{p.name}</strong>
                              <div className="sc-prod-sub">
                                {p.variants.length} phân loại SKU · {p.weightGrams ?? 250}g
                                {p.reviewSummary && p.reviewSummary.reviewCount > 0 && (
                                  <>
                                    {' '}
                                    · <Star size={12} weight="fill" color="#f59e0b" />{' '}
                                    {(
                                      p.reviewSummary.trustWeightedRating ??
                                      p.reviewSummary.avgRating
                                    ).toFixed(1)}{' '}
                                    ({p.reviewSummary.reviewCount})
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td>
                          <div className="sc-cat-stack">
                            <span className="seller-badge seller-badge-neutral">
                              {p.subCategory || CATEGORY_LABELS[p.category]}
                            </span>
                            <small className="sc-muted-text">
                              {p.categoryPath?.join(' › ') || CATEGORY_LABELS[p.category]}
                            </small>
                          </div>
                        </td>

                        <td>
                          <strong className="is-rose-txt">
                            {minP === maxP
                              ? formatVnd(minP)
                              : `${formatVnd(minP)} – ${formatVnd(maxP)}`}
                          </strong>
                        </td>

                        <td>
                          <span
                            className={`sc-stock-num ${
                              totalStock === 0
                                ? 'is-zero'
                                : totalStock <= 5
                                  ? 'is-low'
                                  : ''
                            }`}
                          >
                            {totalStock} sp
                          </span>
                        </td>

                        <td>
                          {shield.status === 'WARNING' ? (
                            <span
                              className="seller-badge seller-badge-warning"
                              title={shield.message}
                            >
                              <ShieldWarning size={13} weight="fill" />
                              Khiên Vàng ({shield.negativeCount})
                            </span>
                          ) : (
                            <span
                              className="seller-badge seller-badge-success"
                              title={shield.message}
                            >
                              <ShieldCheck size={13} weight="fill" />
                              An toàn
                            </span>
                          )}
                        </td>

                        <td>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleActiveStatus(p)}
                            className={`sc-status-switch ${
                              p.status === 'ACTIVE' ? 'is-on' : 'is-off'
                            }`}
                          >
                            {p.status === 'ACTIVE' ? 'Đang bán' : 'Đã ẩn'}
                          </button>
                        </td>

                        <td>
                          <div className="sc-row-actions">
                            <button
                              type="button"
                              className="sc-mini-btn"
                              onClick={() => startQuickEdit(p)}
                            >
                              {isQuickEditing ? 'Đóng' : 'Sửa nhanh'}
                            </button>
                            <button
                              type="button"
                              className="sc-mini-btn is-dark"
                              onClick={() => openEditForm(p)}
                            >
                              <PencilSimple size={13} weight="bold" /> Sửa
                            </button>
                            <Link
                              to={`/products/${p.id}`}
                              className="sc-mini-btn"
                              title="Xem trên Sàn Người Mua"
                            >
                              Xem
                            </Link>
                          </div>
                        </td>
                      </tr>

                      {isQuickEditing && (
                        <tr key={`${p.id}-quick`} className="sc-quick-edit-row">
                          <td colSpan={7}>
                            <div className="sc-quick-edit-panel">
                              <strong>Cập nhật nhanh Giá &amp; Tồn kho từng SKU:</strong>
                              <div className="sc-quick-sku-grid">
                                {quickVariants.map((qv, idx) => (
                                  <div key={qv.id} className="sc-quick-sku-card">
                                    <code>{qv.skuCode}</code>
                                    <label>
                                      Giá (₫):
                                      <input
                                        type="number"
                                        min={1000}
                                        className="sc-input is-sm"
                                        value={qv.sellingPrice}
                                        onChange={(e) =>
                                          setQuickVariants((prev) =>
                                            prev.map((item, i) =>
                                              i === idx
                                                ? { ...item, sellingPrice: e.target.value }
                                                : item,
                                            ),
                                          )
                                        }
                                      />
                                    </label>
                                    <label>
                                      Kho:
                                      <input
                                        type="number"
                                        min={0}
                                        className="sc-input is-sm"
                                        value={qv.stock}
                                        onChange={(e) =>
                                          setQuickVariants((prev) =>
                                            prev.map((item, i) =>
                                              i === idx
                                                ? { ...item, stock: e.target.value }
                                                : item,
                                            ),
                                          )
                                        }
                                      />
                                    </label>
                                  </div>
                                ))}
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                                <button
                                  type="button"
                                  className="seller-refresh-btn"
                                  onClick={() => setQuickEditId(null)}
                                >
                                  Hủy
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  className="seller-btn-primary"
                                  onClick={() => void saveQuickEdit(p)}
                                >
                                  <FloppyDisk size={14} weight="bold" />
                                  {isBusy ? 'Đang lưu...' : 'Lưu sửa nhanh'}
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
