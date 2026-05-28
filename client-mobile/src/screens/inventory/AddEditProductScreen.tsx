import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Image,
} from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';

import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { createProduct, updateProduct, fetchProductById } from '../../store/slices/inventorySlice';
import { productSchema } from '../../utils/validators';
import { colors, typography, spacing, borderRadius } from '../../theme';
import AppInput from '../../components/common/AppInput';
import AppButton from '../../components/common/AppButton';
import AppLoader from '../../components/common/AppLoader';
import { InventoryStackParamList, InventoryScreenNavigationProp } from '../../navigation/types';

type Route = RouteProp<InventoryStackParamList, 'AddEditProduct'>;

const AddEditProductScreen: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigation = useNavigation<InventoryScreenNavigationProp<'AddEditProduct'>>();
  const route = useRoute<Route>();
  const productId = route.params?.productId;
  const isEdit = !!productId;

  const { selectedProduct, loading } = useAppSelector((s) => s.inventory);
  const [image, setImage] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(productSchema),
    defaultValues: {
      name: '',
      sku: '',
      category: '',
      unit: '',
      description: '',
      costPrice: 0,
      sellingPrice: 0,
      taxPercent: 0,
      openingQuantity: 0,
      reorderLevel: 0,
      maxLevel: 0,
    },
  });

  useEffect(() => {
    if (isEdit && productId) {
      dispatch(fetchProductById(productId));
    }
  }, [dispatch, isEdit, productId]);

  useEffect(() => {
    if (isEdit && selectedProduct) {
      setValue('name', selectedProduct.name);
      setValue('sku', selectedProduct.sku);
      setValue('category', selectedProduct.category);
      setValue('unit', selectedProduct.unit);
      setValue('description', selectedProduct.description || '');
      setValue('costPrice', selectedProduct.costPrice);
      setValue('sellingPrice', selectedProduct.sellingPrice);
      setValue('taxPercent', selectedProduct.taxPercent);
      setValue('openingQuantity', selectedProduct.quantity);
      setValue('reorderLevel', selectedProduct.reorderLevel);
      setValue('maxLevel', selectedProduct.maxLevel);
      setImage(selectedProduct.image || null);
    }
  }, [isEdit, selectedProduct, setValue]);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 1,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  const onSubmit = async (data: any) => {
    const payload = { ...data, image };
    if (isEdit && productId) {
      await dispatch(updateProduct({ id: productId, data: payload }));
    } else {
      await dispatch(createProduct(payload));
    }
    navigation.goBack();
  };

  if (isEdit && loading) return <AppLoader message="Loading product..." />;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <TouchableOpacity style={styles.imagePicker} onPress={pickImage}>
          {image ? (
            <Image source={{ uri: image }} style={styles.previewImage} />
          ) : (
            <View style={styles.placeholder}>
              <Ionicons name="camera-outline" size={40} color={colors.text.muted} />
              <Text style={styles.placeholderText}>Add Product Image</Text>
            </View>
          )}
        </TouchableOpacity>

        <View style={styles.form}>
          <Controller
            control={control}
            name="name"
            render={({ field: { onChange, onBlur, value } }) => (
              <AppInput
                label="Product Name *"
                placeholder="Enter product name"
                onBlur={onBlur}
                onChangeText={onChange}
                value={value}
                error={errors.name?.message}
              />
            )}
          />

          <View style={styles.row}>
            <View style={styles.flex1}>
              <Controller
                control={control}
                name="sku"
                render={({ field: { onChange, onBlur, value } }) => (
                  <AppInput
                    label="SKU *"
                    placeholder="E.g. PRD-001"
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    error={errors.sku?.message}
                  />
                )}
              />
            </View>
            <View style={[styles.flex1, { marginLeft: spacing.md }]}>
              <Controller
                control={control}
                name="category"
                render={({ field: { onChange, onBlur, value } }) => (
                  <AppInput
                    label="Category *"
                    placeholder="E.g. Electronics"
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    error={errors.category?.message}
                  />
                )}
              />
            </View>
          </View>

          <Controller
            control={control}
            name="unit"
            render={({ field: { onChange, onBlur, value } }) => (
              <AppInput
                label="Unit *"
                placeholder="E.g. Pcs, Kg, Box"
                onBlur={onBlur}
                onChangeText={onChange}
                value={value}
                error={errors.unit?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="description"
            render={({ field: { onChange, onBlur, value } }) => (
              <AppInput
                label="Description"
                placeholder="Enter description"
                multiline
                numberOfLines={3}
                onBlur={onBlur}
                onChangeText={onChange}
                value={value}
                error={errors.description?.message}
                style={{ height: 80, textAlignVertical: 'top' }}
              />
            )}
          />

          <Text style={styles.sectionTitle}>Pricing</Text>
          <View style={styles.row}>
            <View style={styles.flex1}>
              <Controller
                control={control}
                name="costPrice"
                render={({ field: { onChange, onBlur, value } }) => (
                  <AppInput
                    label="Cost Price *"
                    placeholder="0.00"
                    keyboardType="numeric"
                    onBlur={onBlur}
                    onChangeText={(val) => onChange(Number(val))}
                    value={value.toString()}
                    error={errors.costPrice?.message}
                    leftIcon="cash-outline"
                  />
                )}
              />
            </View>
            <View style={[styles.flex1, { marginLeft: spacing.md }]}>
              <Controller
                control={control}
                name="sellingPrice"
                render={({ field: { onChange, onBlur, value } }) => (
                  <AppInput
                    label="Selling Price *"
                    placeholder="0.00"
                    keyboardType="numeric"
                    onBlur={onBlur}
                    onChangeText={(val) => onChange(Number(val))}
                    value={value.toString()}
                    error={errors.sellingPrice?.message}
                    leftIcon="pricetag-outline"
                  />
                )}
              />
            </View>
          </View>

          <Text style={styles.sectionTitle}>Inventory</Text>
          <Controller
            control={control}
            name="openingQuantity"
            render={({ field: { onChange, onBlur, value } }) => (
              <AppInput
                label="Opening Quantity *"
                placeholder="0"
                keyboardType="numeric"
                onBlur={onBlur}
                onChangeText={(val) => onChange(Number(val))}
                value={value.toString()}
                error={errors.openingQuantity?.message}
              />
            )}
          />

          <AppButton
            label={isEdit ? 'Update Product' : 'Add Product'}
            onPress={handleSubmit(onSubmit)}
            style={styles.submitBtn}
            loading={loading}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingBottom: spacing.xl,
  },
  imagePicker: {
    height: 200,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  previewImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  placeholder: {
    alignItems: 'center',
  },
  placeholderText: {
    marginTop: spacing.sm,
    fontFamily: typography.fonts.body,
    color: colors.text.muted,
  },
  form: {
    padding: spacing.base,
  },
  row: {
    flexDirection: 'row',
  },
  flex1: {
    flex: 1,
  },
  sectionTitle: {
    fontFamily: typography.fonts.subheading,
    fontSize: typography.sizes.md,
    color: colors.primary,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  submitBtn: {
    marginTop: spacing.lg,
  },
});

export default AddEditProductScreen;
