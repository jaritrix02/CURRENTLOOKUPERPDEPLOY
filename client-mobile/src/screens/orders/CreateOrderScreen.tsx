import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { createOrder } from '../../store/slices/ordersSlice';
import { fetchProducts } from '../../store/slices/inventorySlice';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import AppInput from '../../components/common/AppInput';
import AppButton from '../../components/common/AppButton';
import SearchBar from '../../components/common/SearchBar';
import { formatINR } from '../../utils/formatters';

import { OrdersScreenNavigationProp } from '../../navigation/types';

const CreateOrderScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigation = useNavigation<OrdersScreenNavigationProp<'CreateOrder'>>();
  const { products } = useAppSelector((s) => s.inventory);
  const { loading } = useAppSelector((s) => s.orders);

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [cart, setCart] = useState<any[]>([]);
  const [showProductModal, setShowProductModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    dispatch(fetchProducts({ page: 1, limit: 100 }));
  }, [dispatch]);

  const addToCart = (product: any) => {
    const existing = cart.find((item) => item.id === product.id);
    if (existing) {
      setCart(cart.map((item) => 
        item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
      ));
    } else {
      setCart([...cart, { ...product, quantity: 1 }]);
    }
    setShowProductModal(false);
  };

  const removeFromCart = (id: string) => {
    setCart(cart.filter((item) => item.id !== id));
  };

  const updateQuantity = (id: string, qty: number) => {
    if (qty <= 0) {
      removeFromCart(id);
      return;
    }
    setCart(cart.map((item) => 
      item.id === id ? { ...item, quantity: qty } : item
    ));
  };

  const calculateTotal = () => {
    return cart.reduce((acc, item) => acc + (item.sellingPrice * item.quantity), 0);
  };

  const handleSubmit = async () => {
    if (!customerName || cart.length === 0) return;

    const payload = {
      customerName,
      customerEmail,
      items: cart.map((item) => ({
        productId: item.id,
        quantity: item.quantity,
        price: item.sellingPrice,
      })),
    };

    await dispatch(createOrder(payload));
    navigation.goBack();
  };

  const filteredProducts = products.filter((p) => 
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.sku.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Customer Details</Text>
          <AppInput
            label="Customer Name *"
            placeholder="Enter customer name"
            value={customerName}
            onChangeText={setCustomerName}
          />
          <AppInput
            label="Customer Email"
            placeholder="customer@email.com"
            value={customerEmail}
            onChangeText={setCustomerEmail}
            keyboardType="email-address"
          />
        </View>

        <View style={styles.section}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Order Items</Text>
            <TouchableOpacity onPress={() => setShowProductModal(true)}>
              <Text style={styles.addText}>+ Add Item</Text>
            </TouchableOpacity>
          </View>

          {cart.length === 0 ? (
            <View style={styles.emptyCart}>
              <Ionicons name="cart-outline" size={40} color={colors.text.muted} />
              <Text style={styles.emptyText}>No items added yet</Text>
            </View>
          ) : (
            cart.map((item) => (
              <View key={item.id} style={styles.cartItem}>
                <View style={styles.itemInfo}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemPrice}>{formatINR(item.sellingPrice)} / unit</Text>
                </View>
                <View style={styles.qtyControls}>
                  <TouchableOpacity onPress={() => updateQuantity(item.id, item.quantity - 1)}>
                    <Ionicons name="remove-circle-outline" size={28} color={colors.primary} />
                  </TouchableOpacity>
                  <Text style={styles.qtyText}>{item.quantity}</Text>
                  <TouchableOpacity onPress={() => updateQuantity(item.id, item.quantity + 1)}>
                    <Ionicons name="add-circle-outline" size={28} color={colors.primary} />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.rowBetween}>
          <Text style={styles.totalLabel}>Total Amount:</Text>
          <Text style={styles.totalValue}>{formatINR(calculateTotal())}</Text>
        </View>
        <AppButton
          label="Place Order"
          onPress={handleSubmit}
          disabled={!customerName || cart.length === 0}
          loading={loading}
        />
      </View>

      <Modal visible={showProductModal} animationType="slide">
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Select Product</Text>
            <TouchableOpacity onPress={() => setShowProductModal(false)}>
              <Ionicons name="close" size={28} color={colors.text.primary} />
            </TouchableOpacity>
          </View>
          <View style={styles.modalSearch}>
            <SearchBar value={searchQuery} onChangeText={setSearchQuery} />
          </View>
          <FlatList
            data={filteredProducts}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.productItem} onPress={() => addToCart(item)}>
                <View>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemSku}>{item.sku} | Stock: {item.quantity}</Text>
                </View>
                <Text style={styles.itemPrice}>{formatINR(item.sellingPrice)}</Text>
              </TouchableOpacity>
            )}
            contentContainerStyle={styles.productList}
          />
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    padding: spacing.base,
    paddingBottom: spacing['4xl'],
  },
  section: {
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    fontFamily: typography.fonts.subheading,
    fontSize: typography.sizes.md,
    color: colors.text.primary,
    marginBottom: spacing.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  addText: {
    fontFamily: typography.fonts.bodyMedium,
    color: colors.accent,
  },
  emptyCart: {
    alignItems: 'center',
    padding: spacing.xl,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  emptyText: {
    marginTop: spacing.sm,
    fontFamily: typography.fonts.body,
    color: colors.text.muted,
  },
  cartItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.sm,
    ...shadows.sm,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontFamily: typography.fonts.bodyMedium,
    fontSize: typography.sizes.base,
    color: colors.text.primary,
  },
  itemPrice: {
    fontFamily: typography.fonts.body,
    fontSize: typography.sizes.sm,
    color: colors.text.secondary,
    marginTop: 2,
  },
  qtyControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  qtyText: {
    marginHorizontal: spacing.md,
    fontFamily: typography.fonts.subheading,
    fontSize: typography.sizes.md,
  },
  footer: {
    padding: spacing.base,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    ...shadows.lg,
  },
  totalLabel: {
    fontFamily: typography.fonts.body,
    fontSize: typography.sizes.md,
    color: colors.text.secondary,
  },
  totalValue: {
    fontFamily: typography.fonts.heading,
    fontSize: typography.sizes.lg,
    color: colors.primary,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: colors.background,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    fontFamily: typography.fonts.heading,
    fontSize: typography.sizes.lg,
  },
  modalSearch: {
    padding: spacing.base,
  },
  productList: {
    paddingHorizontal: spacing.base,
  },
  productItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemSku: {
    fontFamily: typography.fonts.body,
    fontSize: typography.sizes.xs,
    color: colors.text.muted,
  },
});

export default CreateOrderScreen;
