'use client';

import { useState } from 'react';
import { useCartStore } from '@/stores/cartStore';
import { MenuItem } from '@/types';
import toast from 'react-hot-toast';
import { Plus, Minus, X, ShoppingBag } from 'lucide-react';
import Image from 'next/image';

interface Props {
  item: MenuItem;
  restaurantName: string;
  restaurantId?: string;
  disabled?: boolean;  // Add this prop for restaurant closed state
}

export default function MenuItemCard({ item, restaurantName, restaurantId: _restaurantId, disabled = false }: Props) {
  const { items, addItem, removeItem, updateQuantity } = useCartStore();
  const quantity = items.find((i) => i.id === item.id)?.quantity || 0;
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [modalQty, setModalQty] = useState(1);

  const handleAddToCart = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (disabled) {
      toast.error('Restaurant is currently closed');
      return;
    }
    if (!item.isAvailable) {
      toast.error('This item is currently unavailable');
      return;
    }
    addItem(item, restaurantName, 1);
    toast.success(`Added ${item.name} to cart`);
  };

  const handleRemoveFromCart = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (disabled) {
      toast.error('Restaurant is currently closed');
      return;
    }
    if (quantity > 0) {
      if (quantity === 1) {
        removeItem(item.id);
      } else {
        updateQuantity(item.id, quantity - 1);
      }
      toast.success(`Removed 1 ${item.name} from cart`);
    }
  };

  const handleModalAddToCart = () => {
    if (disabled) {
      toast.error('Restaurant is currently closed');
      return;
    }
    if (!item.isAvailable) {
      toast.error('This item is currently unavailable');
      return;
    }
    addItem(item, restaurantName, modalQty);
    toast.success(`Added ${modalQty} × ${item.name} to cart`);
    setShowDetailModal(false);
    setModalQty(1);
  };

  // Get emoji based on category
  const getCategoryEmoji = () => {
    const categoryEmojis: Record<string, string> = {
      'Pizza': '🍕',
      'Burger': '🍔',
      'Biryani': '🍛',
      'Curry': '🍲',
      'Dessert': '🍰',
      'Beverage': '🥤',
      'Appetizer': '🍿',
      'Noodles': '🍜',
      'Rice Bowl': '🍚',
      'BBQ': '🔥',
      'Stew': '🍲',
      'Fried': '🍗',
      'Sandwich': '🥪',
      'Meat Box': '🍖',
      'Waffle': '🧇',
      'Pastry': '🥐',
      'Ice Cream': '🍦',
      'Salad': '🥗',
      'Soup': '🥣',
      'Seafood': '🦐',
      'Breakfast': '🍳',
    };
    return categoryEmojis[item.category] || '🍽️';
  };

  // Check if the item is disabled (restaurant closed OR item unavailable)
  const isDisabled = disabled || !item.isAvailable;
  
  // Get disabled message
  const getDisabledMessage = () => {
    if (disabled) return 'Restaurant is closed';
    if (!item.isAvailable) return 'Currently unavailable';
    return '';
  };

  return (
    <>
      <div
        onClick={() => {
          setModalQty(1);
          setShowDetailModal(true);
        }}
        className="bg-white rounded-2xl border border-gray-200 p-4 flex gap-4 transition-all hover:shadow-md hover:border-orange-200 cursor-pointer"
      >
      {/* Left Content: Text Details */}
      <div className="flex-1 flex flex-col justify-between">
        <div>
          <h3 className="text-lg font-bold text-gray-800 leading-tight">
            {item.name}
          </h3>
          <p className="text-gray-700 font-medium mt-1">
            ৳{item.price}
          </p>
          <p className="text-gray-400 text-sm mt-2 line-clamp-2 leading-relaxed">
            {item.description}
          </p>
        </div>
        
        {!item.isAvailable && (
          <p className="text-xs text-red-500 font-medium mt-2">Currently unavailable</p>
        )}
        {disabled && item.isAvailable && (
          <p className="text-xs text-amber-500 font-medium mt-2">Restaurant closed</p>
        )}
      </div>

      {/* Right Content: Photo / Emoji & Action Button */}
      <div className="relative w-28 h-28 shrink-0">
        <div className="w-full h-full rounded-xl overflow-hidden bg-linear-to-br from-orange-100 to-orange-200 flex items-center justify-center relative">
          {item.imageUrl ? (
            <Image
              src={item.imageUrl}
              alt={item.name}
              fill
              className="object-cover"
              unoptimized
            />
          ) : (
            <span className="text-5xl">{getCategoryEmoji()}</span>
          )}
        </div>

        {/* Floating Action Button */}
        <div className="absolute -bottom-2 -right-2" onClick={(e) => e.stopPropagation()}>
          {quantity > 0 && !isDisabled ? (
            <div className="flex items-center bg-orange-500 text-white rounded-full p-1 shadow-lg ring-2 ring-white">
              <button
                type="button"
                onClick={handleRemoveFromCart}
                className="w-7 h-7 flex items-center justify-center hover:bg-orange-600 rounded-full transition"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-2 text-sm font-bold min-w-5 text-center">
                {quantity}
              </span>
              <button
                type="button"
                onClick={handleAddToCart}
                className="w-7 h-7 flex items-center justify-center hover:bg-orange-600 rounded-full transition"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={isDisabled}
              className={`w-10 h-10 rounded-full flex items-center justify-center shadow-md transition-transform active:scale-95 ring-2 ring-white ${
                !isDisabled
                  ? 'bg-orange-500 text-white hover:bg-orange-600'
                  : 'bg-gray-300 text-gray-500 cursor-not-allowed'
              }`}
              title={getDisabledMessage()}
            >
              <Plus className="w-6 h-6 stroke-[3px]" />
            </button>
          )}
        </div>
      </div>
    </div>

      {/* Item Detail Modal */}
      {showDetailModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setShowDetailModal(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-gray-100"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Image / Hero */}
            <div className="relative h-56 bg-linear-to-br from-orange-100 to-orange-200 flex items-center justify-center">
              {item.imageUrl ? (
                <Image
                  src={item.imageUrl}
                  alt={item.name}
                  fill
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <span className="text-7xl">{getCategoryEmoji()}</span>
              )}
              <button
                type="button"
                onClick={() => setShowDetailModal(false)}
                className="absolute top-3 right-3 w-9 h-9 bg-white/90 hover:bg-white text-gray-700 rounded-full flex items-center justify-center shadow-md transition"
                aria-label="Close item details"
              >
                <X className="w-5 h-5" />
              </button>
              {item.category && (
                <span className="absolute bottom-3 left-3 px-3 py-1 bg-white/90 backdrop-blur-xs text-gray-800 text-xs font-semibold rounded-full shadow-xs">
                  {item.category}
                </span>
              )}
            </div>

            {/* Body */}
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-xl font-bold text-gray-900">{item.name}</h3>
                  <p className="text-xs text-gray-400 mt-0.5">{restaurantName}</p>
                </div>
                <span className="text-xl font-extrabold text-orange-600 shrink-0">
                  ৳{Number(item.price).toFixed(0)}
                </span>
              </div>

              {item.description ? (
                <p className="text-sm text-gray-600 leading-relaxed">{item.description}</p>
              ) : (
                <p className="text-sm text-gray-400 italic">Freshly prepared to order.</p>
              )}

              {isDisabled && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs font-medium text-amber-800">
                  {getDisabledMessage()}
                </div>
              )}

              {/* Quantity Stepper & Add Button */}
              <div className="pt-2 flex items-center gap-3">
                <div className="flex items-center border border-gray-200 rounded-xl bg-gray-50">
                  <button
                    type="button"
                    onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                    disabled={isDisabled || modalQty <= 1}
                    className="p-3 text-gray-600 hover:text-orange-600 disabled:opacity-40 transition"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-3 text-sm font-bold text-gray-900 min-w-8 text-center">
                    {modalQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setModalQty((q) => q + 1)}
                    disabled={isDisabled}
                    className="p-3 text-gray-600 hover:text-orange-600 disabled:opacity-40 transition"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleModalAddToCart}
                  disabled={isDisabled}
                  className="flex-1 py-3 px-4 bg-orange-500 hover:bg-orange-600 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-bold text-sm rounded-xl shadow-md shadow-orange-500/20 flex items-center justify-center gap-2 transition"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Add • ৳{(Number(item.price) * modalQty).toFixed(0)}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}