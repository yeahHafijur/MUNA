import { usePreferences } from '../hooks/usePreferences';
import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Package, Minus, Plus } from 'lucide-react-native';
import { getImageUrl } from '@/utils/format';
import { Product } from '@/types';

interface ProductCardProps {
  product: Product;
  onClick?: () => void;
  onAddClick?: (e: any) => void;
  quantity?: number;
  onIncrement?: () => void;
  onDecrement?: () => void;
}

const ProductCard: React.FC<ProductCardProps> = memo(({
  product,
  onClick,
  onAddClick,
  quantity = 0,
  onIncrement,
  onDecrement,
}) => {
  const currentPrice = product.price || 0;
  const mrp = Number(product.mrp);
  const discount = mrp > currentPrice ? Math.floor(100 * (mrp - currentPrice) / mrp) : 0;
  const shop = typeof product.shopId === 'object' ? product.shopId : undefined;
  const closed = product.shopIsOpen === false || shop?.isOpen === false;
  const { t, lowData } = usePreferences();
  const status = closed ? 'Shop closed' : product.inStock === false ? 'Out of stock' : '';
  const category = typeof product.category === 'string' ? product.category : product.category?.name;
  const unit = product.quantity || (category && !/^[a-f\d]{24}$/i.test(category) ? category : '');
  const [failed, setFailed] = React.useState<string>();
  const image = getImageUrl(product.image, lowData, 220);

  return (
    <View className="bg-white rounded-[20px] border border-slate-200 overflow-hidden grow">
      <Pressable accessibilityRole="button" onPress={onClick} className="grow">
        <View className="w-full bg-slate-50 items-center justify-center" style={{ aspectRatio: 1.13 }}>
          {image && image !== failed ? (
            <Image source={{ uri: image }} style={{ width: '86%', height: '82%', marginTop: 8 }}
              contentFit="contain" cachePolicy="memory-disk" transition={160} onError={() => setFailed(image)} />
          ) : <Package size={36} color="#94a3b8" />}
          {!!(status || discount) && (
            <View className={`absolute top-2 left-0 rounded-r-lg px-2 py-1 ${status ? 'bg-slate-800' : 'bg-amber-400'}`}>
              <Text className={`text-[10px] font-black ${status ? 'text-white' : 'text-slate-900'}`}>
                {status || `${discount}% OFF`}
              </Text>
            </View>
          )}
        </View>
        <View className="px-3 pt-2 grow">
          <Text numberOfLines={1} className="text-[11px] font-bold text-emerald-700 min-h-[16px]">{unit}</Text>
          <Text numberOfLines={2} className="text-[15px] font-extrabold text-slate-900 tracking-tight leading-[19px] min-h-[38px] mt-1">{product.name}</Text>
          {!!shop?.name && <Text numberOfLines={1} className="text-xs text-slate-500 mt-1">{shop.name}</Text>}
          <View className="mt-auto py-2 flex-row flex-wrap items-center gap-1">
            <Text className="text-[18px] font-black text-slate-900">₹{currentPrice}</Text>
            {mrp > currentPrice && <Text className="text-xs text-slate-500 line-through">₹{mrp}</Text>}
          </View>
        </View>
      </Pressable>
      <View className="mx-2.5 mb-2.5">
        {quantity > 0 ? (
          <View className="flex-row items-center justify-between bg-emerald-800 rounded-xl">
            <Pressable accessibilityRole="button" accessibilityLabel={'Decrease ' + product.name} onPress={onDecrement}
              className="w-[36%] h-11 items-center justify-center"><Minus size={17} color="white" /></Pressable>
            <Text className="text-white font-bold">{quantity}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={'Increase ' + product.name} onPress={onIncrement}
              disabled={!!status} className="w-[36%] h-11 items-center justify-center">
              <Plus size={17} color={status ? '#94a3b8' : 'white'} />
            </Pressable>
          </View>
        ) : (
          <Pressable accessibilityRole="button" disabled={!!status} onPress={onAddClick || onClick}
            className={`rounded-xl min-h-[44px] flex-row items-center justify-center gap-1 ${status ? 'bg-slate-100' : 'bg-emerald-700'}`}>
            {!!onAddClick && !status && <Plus size={16} color="white" />}
            <Text className={`text-[13px] font-extrabold ${status ? 'text-slate-600' : 'text-white'}`}>
              {t(status || (onAddClick ? 'Add to cart' : 'View item'))}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
});

ProductCard.displayName = 'ProductCard';

export default ProductCard;
