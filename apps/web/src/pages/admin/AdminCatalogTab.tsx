import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  ArrowClockwise,
  ArrowSquareOut,
  CheckCircle,
  FolderSimple,
  MagnifyingGlass,
  Package,
  Plus,
  Prohibit,
  ShieldWarning,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { formatVnd } from '../../services/catalogApi';
import {
  addAdminSubCategory,
  ADMIN_CATEGORY_LABELS_VI,
  AdminCategoryNodeDto,
  AdminProductRowDto,
  fetchAdminCategories,
  fetchAdminProducts,
  moderateAdminProductQuick,
  REASON_CODE_LABELS_VI,
  REASON_CODES,
  ReasonCode,
  removeAdminSubCategory,
} from '../../services/adminApi';

interface AdminCatalogTabProps {
  token: string;
  onMutated: () => void;
}

export function AdminCatalogTab({ token, onMutated }: AdminCatalogTabProps) {
  const [subTab, setSubTab] = useState<'products' | 'categories'>('products');
  const [products, setProducts] = useState<AdminProductRowDto[]>([]);
  const [categories, setCategories] = useState<AdminCategoryNodeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [modalTarget, setModalTarget] = useState<{
    product: AdminProductRowDto;
    action: 'WARN' | 'RESTRICT' | 'RESTORE_SALE';
  } | null>(null);
  const [reasonCode, setReasonCode] = useState<ReasonCode>('MISLEADING_LISTING');

  const [newSubByCat, setNewSubByCat] = useState<Record<string, string>>({});

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminProducts(token, {
        q: query.trim() || undefined,
        category: categoryFilter,
        status: statusFilter,
      });
      setProducts(data);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không tải được danh sách sản phẩm.',
      });
    } finally {
      setLoading(false);
    }
  }, [token, query, categoryFilter, statusFilter]);

  const loadCategories = useCallback(async () => {
    try {
      const data = await fetchAdminCategories(token);
      setCategories(data);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không tải được cây danh mục.',
      });
    }
  }, [token]);

  useEffect(() => {
    if (subTab === 'products') {
      const t = window.setTimeout(() => void loadProducts(), 180);
      return () => window.clearTimeout(t);
    }
    void loadCategories();
  }, [subTab, loadProducts, loadCategories]);

  async function handleConfirmModeration() {
    if (!modalTarget) return;
    setBusyId(modalTarget.product.id);
    setNotice(null);
    try {
      await moderateAdminProductQuick(token, modalTarget.product.id, {
        action: modalTarget.action,
        reasonCode,
      });
      const verb =
        modalTarget.action === 'WARN'
          ? 'Đã gửi nhắc nhở'
          : modalTarget.action === 'RESTRICT'
            ? 'Đã tạm gỡ sản phẩm khỏi toàn sàn & Buyer AI'
            : 'Đã mở bán lại sản phẩm';
      setNotice({
        type: 'ok',
        text: `${verb}: "${modalTarget.product.name}" (đã ghi Nhật ký Kiểm toán).`,
      });
      setModalTarget(null);
      await loadProducts();
      onMutated();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể xử lý sản phẩm.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleAddSubCategory(e: FormEvent, catSlug: string) {
    e.preventDefault();
    const name = (newSubByCat[catSlug] ?? '').trim();
    if (!name) return;
    setBusyId(catSlug);
    setNotice(null);
    try {
      const updated = await addAdminSubCategory(token, catSlug, name);
      setCategories(updated);
      setNewSubByCat((prev) => ({ ...prev, [catSlug]: '' }));
      setNotice({ type: 'ok', text: `Đã thêm danh mục con "${name}" vào hệ thống.` });
      onMutated();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thêm được danh mục con.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemoveSubCategory(catSlug: string, subSlug: string, subName: string) {
    setBusyId(`${catSlug}:${subSlug}`);
    setNotice(null);
    try {
      const updated = await removeAdminSubCategory(token, catSlug, subSlug);
      setCategories(updated);
      setNotice({ type: 'ok', text: `Đã xóa danh mục con "${subName}".` });
      onMutated();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không xóa được danh mục con.',
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {notice && (
        <div className={`adm-alert ${notice.type === 'ok' ? 'is-ok' : 'is-err'}`} role="status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {notice.type === 'ok' ? <CheckCircle size={18} weight="fill" /> : <WarningCircle size={18} weight="fill" />}
            <span>{notice.text}</span>
          </div>
          <button type="button" className="adm-btn adm-btn-sm" onClick={() => setNotice(null)}>
            Đóng
          </button>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div className="adm-subtabs" role="tablist">
          <button
            type="button"
            className={`adm-subtab ${subTab === 'products' ? 'is-active' : ''}`}
            onClick={() => setSubTab('products')}
          >
            Sản phẩm toàn sàn ({products.length})
          </button>
          <button
            type="button"
            className={`adm-subtab ${subTab === 'categories' ? 'is-active' : ''}`}
            onClick={() => setSubTab('categories')}
          >
            Cây Danh mục ({categories.length})
          </button>
        </div>
      </div>

      {subTab === 'products' ? (
        <div className="adm-card" style={{ gap: 14 }}>
          <div className="adm-toolbar">
            <div className="adm-toolbar-filters">
              <div style={{ position: 'relative', minWidth: 240, flex: '1 1 250px', maxWidth: 360 }}>
                <MagnifyingGlass
                  size={15}
                  style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--adm-muted)' }}
                />
                <input
                  type="search"
                  className="adm-input"
                  style={{ width: '100%', paddingLeft: 34 }}
                  placeholder="Tìm tên sản phẩm, gian hàng, nhóm..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              <select
                className="adm-select"
                aria-label="Lọc ngành hàng"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="ALL">Tất cả ngành hàng</option>
                <option value="FASHION">Thời trang</option>
                <option value="LIPSTICK">Son môi</option>
                <option value="SKINCARE">Chăm sóc da (Skincare)</option>
              </select>

              <select
                className="adm-select"
                aria-label="Lọc trạng thái sản phẩm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">Mọi trạng thái</option>
                <option value="ACTIVE">Đang mở bán</option>
                <option value="RESTRICTED">Đang bị Admin tạm gỡ</option>
                <option value="SELLER_HIDDEN">Shop tự ẩn (INACTIVE)</option>
                <option value="FLAGGED">Có review bị AI gắn cờ</option>
              </select>
            </div>

            <button type="button" className="adm-btn adm-btn-sm" onClick={() => void loadProducts()} disabled={loading}>
              <ArrowClockwise size={14} />
              <span>Làm mới</span>
            </button>
          </div>

          <div className="adm-table-wrap">
            <table className="adm-data-table">
              <thead>
                <tr>
                  <th>Sản phẩm</th>
                  <th>Gian hàng &amp; Ngành</th>
                  <th>Giá &amp; Tồn kho</th>
                  <th>Độ tin cậy</th>
                  <th>Trạng thái</th>
                  <th>Thao tác 1-click</th>
                </tr>
              </thead>
              <tbody>
                {loading && products.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--adm-muted)' }}>
                      Đang tải danh sách sản phẩm toàn sàn...
                    </td>
                  </tr>
                ) : products.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--adm-muted)' }}>
                      Không có sản phẩm phù hợp bộ lọc.
                    </td>
                  </tr>
                ) : (
                  products.slice(0, 60).map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div className="adm-entity-cell">
                          {p.imageUrl ? (
                            <img src={p.imageUrl} alt="" className="adm-thumb" />
                          ) : (
                            <span className="adm-thumb-fallback">
                              <Package size={18} weight="duotone" />
                            </span>
                          )}
                          <div style={{ minWidth: 0, maxWidth: 280 }}>
                            <div style={{ fontWeight: 700, fontSize: 13, lineHeight: 1.35 }}>
                              {p.name}
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--adm-muted)' }}>
                              {p.subCategory || ADMIN_CATEGORY_LABELS_VI[p.category]} · {p.skuCount} phân loại
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 650, fontSize: 12.5 }}>{p.shopName}</div>
                        <span className="adm-pill" style={{ marginTop: 4 }}>
                          {ADMIN_CATEGORY_LABELS_VI[p.category]}
                        </span>
                      </td>
                      <td>
                        <strong style={{ color: 'var(--adm-plum)' }}>
                          {p.minPrice === p.maxPrice
                            ? formatVnd(p.minPrice)
                            : `${formatVnd(p.minPrice)} – ${formatVnd(p.maxPrice)}`}
                        </strong>
                        <div style={{ fontSize: 11.5, color: p.totalStock === 0 ? '#b91c1c' : 'var(--adm-muted)' }}>
                          Tồn kho: {p.totalStock}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, fontSize: 12.5 }}>
                          {p.reviewCount > 0
                            ? `${p.trustWeightedRating.toFixed(1)}★ · Tin cậy ${p.trustScorePercent}%`
                            : 'Chưa có đánh giá'}
                        </div>
                        {p.unresolvedFlagCount > 0 && (
                          <span className="adm-pill is-danger" style={{ marginTop: 4 }}>
                            {p.unresolvedFlagCount} cờ AI chờ duyệt
                          </span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                          {p.adminRestricted ? (
                            <span className="adm-pill is-danger">Admin tạm gỡ</span>
                          ) : p.shopRestricted ? (
                            <span className="adm-pill is-warn">Shop đang bị khóa</span>
                          ) : p.sellerStatus === 'ACTIVE' ? (
                            <span className="adm-pill is-ok">Đang bán</span>
                          ) : (
                            <span className="adm-pill">Shop tự ẩn</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="adm-row-actions">
                          <a
                            href={`/products/${encodeURIComponent(p.id)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="adm-btn adm-btn-sm"
                            title="Mở trang sản phẩm"
                          >
                            <ArrowSquareOut size={14} />
                          </a>
                          <button
                            type="button"
                            className="adm-btn adm-btn-sm"
                            disabled={busyId === p.id}
                            onClick={() => {
                              setReasonCode('QUALITY_ISSUE');
                              setModalTarget({ product: p, action: 'WARN' });
                            }}
                          >
                            <ShieldWarning size={14} />
                            <span>Nhắc</span>
                          </button>
                          {p.adminRestricted ? (
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm adm-btn-plum"
                              disabled={busyId === p.id}
                              onClick={() => {
                                setReasonCode('ISSUE_RESOLVED');
                                setModalTarget({ product: p, action: 'RESTORE_SALE' });
                              }}
                            >
                              <CheckCircle size={14} />
                              <span>Mở bán</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm"
                              style={{ color: '#b91c1c', borderColor: '#fecaca' }}
                              disabled={busyId === p.id}
                              onClick={() => {
                                setReasonCode('MISLEADING_LISTING');
                                setModalTarget({ product: p, action: 'RESTRICT' });
                              }}
                            >
                              <Prohibit size={14} />
                              <span>Tạm gỡ</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {products.length > 60 && (
            <p style={{ margin: 0, fontSize: 12, color: 'var(--adm-muted)' }}>
              Đang hiển thị 60 / {products.length} sản phẩm. Dùng ô tìm kiếm hoặc bộ lọc ngành để thu hẹp nhanh.
            </p>
          )}
        </div>
      ) : (
        <div className="adm-cat-grid">
          {categories.map((cat) => (
            <section key={cat.slug} className="adm-card" style={{ gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FolderSimple size={20} weight="duotone" color="var(--adm-plum)" />
                  <div>
                    <strong style={{ fontSize: 15 }}>{cat.name}</strong>
                    <div style={{ fontSize: 11.5, color: 'var(--adm-muted)' }}>
                      Slug: <code>{cat.slug}</code> · {cat.productCount} sản phẩm
                    </div>
                  </div>
                </div>
                <span className="adm-pill is-indigo">{ADMIN_CATEGORY_LABELS_VI[cat.aiCategory]}</span>
              </div>

              <div className="adm-subcat-chips">
                {cat.subCategories.map((sub) => (
                  <span key={sub.slug} className="adm-subcat-chip">
                    <span>
                      {sub.name} <small style={{ color: 'var(--adm-muted)' }}>({sub.productCount})</small>
                    </span>
                    <button
                      type="button"
                      aria-label={`Xóa danh mục con ${sub.name}`}
                      disabled={busyId === `${cat.slug}:${sub.slug}`}
                      onClick={() => void handleRemoveSubCategory(cat.slug, sub.slug, sub.name)}
                    >
                      <Trash size={13} />
                    </button>
                  </span>
                ))}
              </div>

              <form
                onSubmit={(e) => void handleAddSubCategory(e, cat.slug)}
                style={{ display: 'flex', gap: 8, marginTop: 'auto' }}
              >
                <input
                  type="text"
                  className="adm-input"
                  style={{ flex: 1, minWidth: 0 }}
                  placeholder="Thêm danh mục con mới..."
                  value={newSubByCat[cat.slug] ?? ''}
                  onChange={(e) => setNewSubByCat((prev) => ({ ...prev, [cat.slug]: e.target.value }))}
                />
                <button
                  type="submit"
                  className="adm-btn adm-btn-sm adm-btn-plum"
                  disabled={busyId === cat.slug || !(newSubByCat[cat.slug] ?? '').trim()}
                >
                  <Plus size={14} weight="bold" />
                  <span>Thêm</span>
                </button>
              </form>
            </section>
          ))}
        </div>
      )}

      {modalTarget && (
        <div className="adm-modal-backdrop" role="dialog" aria-modal="true">
          <div className="adm-modal-card">
            <h3>
              {modalTarget.action === 'WARN'
                ? 'Nhắc nhở sản phẩm'
                : modalTarget.action === 'RESTRICT'
                  ? 'Tạm gỡ sản phẩm khỏi toàn sàn'
                  : 'Mở bán lại sản phẩm'}
            </h3>
            <div style={{ fontSize: 13.5, fontWeight: 700 }}>{modalTarget.product.name}</div>
            <div style={{ fontSize: 12, color: 'var(--adm-muted)' }}>
              Gian hàng: {modalTarget.product.shopName}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label htmlFor="prod-mod-reason" style={{ fontSize: 12, fontWeight: 700 }}>
                Mã lý do (bắt buộc lưu Nhật ký Kiểm toán)
              </label>
              <select
                id="prod-mod-reason"
                className="adm-select"
                value={reasonCode}
                onChange={(e) => setReasonCode(e.target.value as ReasonCode)}
              >
                {REASON_CODES.map((code) => (
                  <option key={code} value={code}>
                    {REASON_CODE_LABELS_VI[code]} ({code})
                  </option>
                ))}
              </select>
            </div>
            <div className="adm-modal-actions">
              <button type="button" className="adm-btn adm-btn-sm" onClick={() => setModalTarget(null)}>
                Hủy
              </button>
              <button
                type="button"
                className="adm-btn adm-btn-sm adm-btn-plum"
                disabled={busyId !== null}
                onClick={() => void handleConfirmModeration()}
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
