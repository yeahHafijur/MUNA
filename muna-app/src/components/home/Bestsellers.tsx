import { usePreferences } from '../../hooks/usePreferences';
import React, { memo } from 'react';
import { ScrollView, Text, View, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import ProductCard from '../ProductCard';
import { useCart } from '@/context/CartContext';

interface BestsellersProps {
  featuredProducts: any[];
  title?: string;
  onClear?: () => void;
}

  const Bestsellers: React.FC<BestsellersProps> = ({ featuredProducts, title, onClear }) => {
    const { t, lowData } = usePreferences();
    const router = useRouter();
    const { cartItems, addToCart, overrideAndReplaceCart, updateQuantity, removeFromCart } = useCart();
  
    if (!featuredProducts || featuredProducts.length === 0) return null;
  
    const handleAddToCart = (product: any, shopId: string) => {
        const result = addToCart(product, shopId);
        if (!result.success && result.error === 'DIFFERENT_SHOP_ERROR') {
            Alert.alert(
                'Replace cart item?',
                'Your cart contains items from another shop. Do you want to discard the selection and add items from this shop?',
                [
                    { text: 'No', style: 'cancel' },
                    { text: 'Replace', onPress: () => overrideAndReplaceCart(product, shopId) }
                ]
            );
        }
    };
  
    return (
      <View className="bg-white px-4 py-6 border-b border-slate-100 mb-2 shadow-sm md:rounded-2xl md:mx-4">
        <View className="flex-row items-center justify-between mb-4">
          <Text className="text-[15px] font-black text-slate-900">{title || t('Popular Near You')}</Text>
              {onClear && <Text onPress={onClear} className="text-emerald-700 text-xs font-semibold">{t('Clear history')}</Text>}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-3 pb-2">
          {featuredProducts.slice(0, lowData ? 4 : 8).map((prod) => {
            const cartItem = cartItems.find((item: any) => item.productId === prod._id);
            const quantity = cartItem ? cartItem.quantity : 0;
            const shopId = prod.shopId?._id || prod.shopId || prod.shop;
            
            return (
              <View key={prod._id} className="w-[164px] sm:w-[184px]">
                <ProductCard
                  product={prod}
                  quantity={quantity}
                  onIncrement={() => updateQuantity(prod._id, quantity + 1)}
                  onDecrement={() => {
                    if (quantity === 1) {
                      removeFromCart(prod._id);
                    } else {
                      updateQuantity(prod._id, quantity - 1);
                    }
                  }}
                  onClick={() => {
                    if (shopId) {
                      router.push(`/product/${shopId}/${prod._id}`);
                    }
                  }}
                  onAddClick={() => {
                    if (shopId) {
                      handleAddToCart(prod, shopId);
                    }
                  }}
                />
              </View>
            );
          })}
        </ScrollView>
      </View>
    );
  };

export default memo(Bestsellers);
