import { useEffect, useState } from 'react';
import {
  ArrowRight,
  MapPin,
  Minus,
  Package,
  Plus,
  ShoppingCart,
  Storefront,
  Trash,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { formatVnd } from '../services/catalogApi';
import {
  BuyerCartResponseDto,
  CartItemDto,
  removeCartItem,
  updateCartItem,
} from '../services/orderApi';

interface BuyerCartDrawerProps {
  open: boolean;
  asPage?: boolean;
  token: string | null;
  cart: BuyerCartResponseDto | null;
  loading: boolean;
  onClose: () => void;
  onCartChange: (nextCart: BuyerCartResponseDto) => void;
  onProceedCheckout: () => void;
  onRequestAuth: () => void;
}

export function BuyerCartDrawer({
  open,
  asPage = false,
  token,
  cart,
  loading,
  onClose,
  onCartChange,
  onProceedCheckout,
  onRequestAuth,
}: BuyerCartDrawerProps) {
  const [busyVariantId, setBusyVariantId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || asPage) return;
    setError(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, asPage, onClose]);

  if (!open) return null;

  async function handleToggleSelect(item: CartItemDto) {
    if (!token) return;
    setBusyVariantId(item.variantId);
    setError(null);
    try {
      const updated = await updateCartItem(token, item.variantId, {
        selected: !item.selected,
      });
      onCartChange(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được lựa chọn.');
    } finally {
      setBusyVariantId(null);
    }
  }

  async function handleGroupSelection(items: CartItemDto[]) {
    if (!token || busyVariantId) return;
    const targetSelected = !items.every((item) => item.selected);
    setBusyVariantId('batch');
    setError(null);
    let latest: BuyerCartResponseDto | null = null;
    try {
      for (const item of items) {
        if (item.selected !== targetSelected) {
          latest = await updateCartItem(token, item.variantId, { selected: targetSelected });
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được lựa chọn.');
    } finally {
      if (latest) onCartChange(latest);
      setBusyVariantId(null);
    }
  }

  async function handleQuantityChange(item: CartItemDto, nextQty: number) {
    if (!token || nextQty < 1) return;
    if (nextQty > item.currentStock) {
      setError(
        `Sản phẩm "${item.productName}" hiện chỉ còn ${item.currentStock} trong kho.`,
      );
      return;
    }
    setBusyVariantId(item.variantId);
    setError(null);
    try {
      const updated = await updateCartItem(token, item.variantId, {
        quantity: nextQty,
      });
      onCartChange(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không đổi được số lượng.');
    } finally {
      setBusyVariantId(null);
    }
  }

  async function handleRemove(variantId: string) {
    if (!token) return;
    setBusyVariantId(variantId);
    setError(null);
    try {
      const updated = await removeCartItem(token, variantId);
      onCartChange(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xóa được sản phẩm.');
    } finally {
      setBusyVariantId(null);
    }
  }

  async function handleDeselectUnavailable() {
    if (!token || !cart) return;
    const targets = cart.shopGroups.flatMap((g) =>
      g.items.filter((i) => i.selected && !i.isAvailable),
    );
    if (targets.length === 0) return;
    setBusyVariantId(targets[0].variantId);
    setError(null);
    try {
      let latest = cart;
      for (const item of targets) {
        latest = await updateCartItem(token, item.variantId, { selected: false });
      }
      onCartChange(latest);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không bỏ chọn được sản phẩm không khả dụng.',
      );
    } finally {
      setBusyVariantId(null);
    }
  }

  const shopGroups = cart?.shopGroups ?? [];
  const selectableItems = shopGroups.flatMap((group) => group.items.filter((item) => item.selected || item.isAvailable));
  const allItemsSelected = Boolean(selectableItems.length && selectableItems.every((item) => item.selected));
  const selectedCount = cart?.selectedItemCount ?? 0;
  const selectedSubtotal = cart?.selectedGoodsSubtotal ?? 0;
  const unavailableSelectedItems = shopGroups.flatMap((g) =>
    g.items.filter((i) => i.selected && !i.isAvailable),
  );
  const hasUnavailableSelected = unavailableSelectedItems.length > 0;
  const hasRestrictedSelected = unavailableSelectedItems.some((i) =>
    /ngừng|tạm ngưng|tạm gỡ|không còn|không tồn tại/i.test(
      i.unavailableReason || '',
    ),
  );

  const cartContent = (
      <section
        className={asPage ? 'purchase-cart' : 'cart-drawer'}
        role={asPage ? undefined : 'dialog'}
        aria-modal={asPage ? undefined : true}
        aria-label={asPage ? 'Sản phẩm trong giỏ' : undefined}
        aria-labelledby={asPage ? undefined : 'cart-drawer-title'}
      >
        {!asPage && <div className="ai-drawer-header">
          <div className="ai-drawer-title-group">
            <span className="cart-avatar-badge" aria-hidden="true">
              <ShoppingCart size={18} weight="fill" />
            </span>
            <div>
              <h2 id="cart-drawer-title">Giỏ hàng Đa Gian Hàng</h2>
              <span className="ai-scope-tag">
                <span>
                  {shopGroups.length > 0
                    ? `${shopGroups.length} gian hàng · ${cart?.totalItems ?? 0} sản phẩm`
                    : 'Tự động tách đơn & tính ship theo từng shop'}
                </span>
              </span>
            </div>
          </div>

          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Đóng giỏ hàng"
          >
            <X size={18} weight="bold" aria-hidden="true" />
          </button>
        </div>}

        <div className="cart-drawer-body">
          {error && (
            <div className="buyer-inline-notice is-error" role="alert">
              <WarningCircle size={16} weight="fill" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {!token ? (
            <div className="cart-empty-state">
              <span className="empty-icon-wrap" aria-hidden="true">
                <ShoppingCart size={28} weight="duotone" />
              </span>
              <h3>Đăng nhập để sử dụng giỏ hàng</h3>
              <p>
                Đăng nhập để xem các sản phẩm đã lưu và tiếp tục mua sắm.
              </p>
              <button
                type="button"
                className="btn-primary-dark"
                onClick={() => {
                  if (!asPage) onClose();
                  onRequestAuth();
                }}
              >
                Đăng nhập Người mua
              </button>
            </div>
          ) : loading ? (
            <div className="cart-empty-state">
              <p>Đang tải giỏ hàng…</p>
            </div>
          ) : shopGroups.length === 0 ? (
            <div className="cart-empty-state">
              <span className="empty-icon-wrap" aria-hidden="true">
                <Package size={28} weight="duotone" />
              </span>
              <h3>Giỏ hàng đang trống</h3>
              <p>
                Thêm sản phẩm bạn thích để bắt đầu đặt hàng.
              </p>
              <button type="button" className="btn-outline" onClick={onClose}>
                Tiếp tục mua sắm
              </button>
            </div>
          ) : (
            <div className="cart-shop-groups">
              {asPage && <div className="purchase-cart-columns" aria-hidden="true">
                <span>Sản phẩm</span><span>Đơn giá</span><span>Số lượng</span><span>Thành tiền</span><span></span>
              </div>}
              {shopGroups.map((group) => {
                const available = group.items.filter((item) => item.isAvailable || item.selected);
                const allSelected = Boolean(available.length && available.every((i) => i.selected));
                const shopBusy = busyVariantId !== null;

                return (
                  <section key={group.shopId} className="cart-shop-card">
                    <div className="cart-shop-head">
                      <label className="cart-check-label">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          disabled={shopBusy || !available.length}
                          onChange={() => void handleGroupSelection(available)}
                        />
                        <Storefront size={16} weight="duotone" aria-hidden="true" />
                        <strong>{group.shopName}</strong>
                      </label>
                      <span className="cart-shop-meta">
                        <MapPin size={12} weight="fill" aria-hidden="true" />
                        <span>
                          {group.pickupAddress?.province || group.shopName}
                        </span>
                      </span>
                    </div>

                    <div className="cart-items-stack">
                      {group.items.map((item) => {
                        const busy = busyVariantId === item.variantId || shopBusy;
                        const attrText = Object.entries(item.attributes || {})
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(' · ');

                        return (
                          <div
                            key={item.variantId}
                            className={`cart-item-row ${!item.isAvailable ? 'is-unavailable' : ''}`}
                          >
                            <input
                              type="checkbox"
                              aria-label={`Chọn ${item.productName}`}
                              checked={item.selected}
                              disabled={busy || (!item.isAvailable && !item.selected)}
                              onChange={() => void handleToggleSelect(item)}
                            />

                            <div className="cart-item-thumb">
                              {item.imageUrl ? (
                                <img src={item.imageUrl} alt={item.productName} />
                              ) : (
                                <Package size={20} weight="duotone" aria-hidden="true" />
                              )}
                            </div>

                            <div className="cart-item-info">
                              <div className="cart-item-top">
                                <h4>{asPage ? <a href={'/products/' + encodeURIComponent(item.productId)}>{item.productName}</a> : item.productName}</h4>
                                <button
                                  type="button"
                                  className="cart-trash-btn"
                                  disabled={busy}
                                  onClick={() => void handleRemove(item.variantId)}
                                  aria-label={`Xóa ${item.productName} khỏi giỏ`}
                                >
                                  <Trash size={15} weight="regular" aria-hidden="true" />
                                </button>
                              </div>

                              <div className="cart-item-sku-line">
                                <code className="sku-mono">{item.skuCode}</code>
                                {attrText && <span>{attrText}</span>}
                              </div>

                              {!item.isAvailable && item.unavailableReason && (
                                <div className="cart-item-warn">
                                  <WarningCircle size={13} weight="fill" aria-hidden="true" />
                                  <span>{item.unavailableReason}</span>
                                </div>
                              )}

                              <div className="cart-item-bottom">
                                <div className="cart-price-col">
                                  <strong>{formatVnd(item.unitSellingPrice)}</strong>
                                  <small>Kho: {item.currentStock}</small>
                                </div>

                                <div className="qty-stepper" aria-label="Điều chỉnh số lượng">
                                  <button
                                    type="button"
                                    disabled={busy || item.quantity <= 1}
                                    onClick={() =>
                                      void handleQuantityChange(
                                        item,
                                        item.quantity - 1,
                                      )
                                    }
                                    aria-label="Giảm số lượng"
                                  >
                                    <Minus size={13} weight="bold" aria-hidden="true" />
                                  </button>
                                  <span>{item.quantity}</span>
                                  <button
                                    type="button"
                                    disabled={busy || item.quantity >= item.currentStock}
                                    onClick={() =>
                                      void handleQuantityChange(
                                        item,
                                        item.quantity + 1,
                                      )
                                    }
                                    aria-label="Tăng số lượng"
                                  >
                                    <Plus size={13} weight="bold" aria-hidden="true" />
                                  </button>
                                </div>
                              </div>
                            </div>
                            {asPage && <strong className="purchase-cart-line-total">{formatVnd(item.lineTotal)}</strong>}
                          </div>
                        );
                      })}
                    </div>

                    <div className="cart-shop-foot">
                      <span>Tạm tính shop ({group.selectedItemCount} sp)</span>
                      <strong>{formatVnd(group.selectedSubtotal)}</strong>
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>

        {token && shopGroups.length > 0 && (
          <div className="cart-drawer-footer">
            {hasUnavailableSelected && (
              <div className="buyer-inline-notice is-warn">
                <WarningCircle size={15} weight="fill" aria-hidden="true" />
                <div style={{ flex: 1 }}>
                  <span>
                    {hasRestrictedSelected
                      ? 'Có sản phẩm hoặc gian hàng đang chọn đã bị tạm gỡ / ngừng bán hoặc hết hàng — bạn có thể bỏ chọn để tiếp tục với các sản phẩm khả dụng khác.'
                      : 'Có sản phẩm đã chọn hết hàng. Bạn có thể bỏ chọn để tiếp tục với các sản phẩm còn lại.'}
                  </span>
                  <div style={{ marginTop: 6 }}>
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ padding: '4px 10px', fontSize: 12 }}
                      disabled={busyVariantId !== null}
                      onClick={() => void handleDeselectUnavailable()}
                    >
                      Bỏ chọn mục không khả dụng ({unavailableSelectedItems.length})
                    </button>
                  </div>
                </div>
              </div>
            )}

            {asPage && <label className="purchase-select-all">
              <input type="checkbox" checked={allItemsSelected}
                disabled={busyVariantId !== null || !selectableItems.length}
                onChange={() => void handleGroupSelection(selectableItems)} />
              Chọn tất cả
            </label>}
            <div className="cart-total-row">
              <span>Tổng tiền hàng ({selectedCount} sản phẩm)</span>
              <strong>{formatVnd(selectedSubtotal)}</strong>
            </div>

            <button
              type="button"
              className="btn-primary-accent is-full"
              disabled={selectedCount === 0 || busyVariantId !== null}
              onClick={onProceedCheckout}
            >
              <span>{asPage ? 'Mua hàng' : 'Thanh toán'}</span>
              <ArrowRight size={17} weight="bold" aria-hidden="true" />
            </button>
          </div>
        )}
      </section>
  );

  if (asPage) return cartContent;
  return (
    <div className="drawer-backdrop" role="presentation" onClick={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      {cartContent}
    </div>
  );
}
