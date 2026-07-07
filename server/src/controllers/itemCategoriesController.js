const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

exports.list = async (req, res) => {
  try {
    const { all } = req.query;
    let categories;
    
    if (all === 'true') {
      // Get distinct categories from items + any standalone categories
      const itemCategories = await prisma.item.findMany({
        where: { category: { not: null, not: '' } },
        select: { category: true },
        distinct: ['category']
      });
      const standalone = await prisma.itemCategory.findMany({
        orderBy: { name: 'asc' }
      });
      
      const fromItems = itemCategories.map(i => ({ 
        id: i.category, 
        name: i.category 
      }));
      const fromDb = standalone.map(c => ({ id: c.id, name: c.name }));
      
      // Merge: standalone first, then from items (de-duplicate by name)
      const existingNames = new Set(fromDb.map(c => c.name.toLowerCase()));
      const merged = [...fromDb];
      fromItems.forEach(item => {
        if (!existingNames.has(item.name.toLowerCase())) {
          merged.push(item);
        }
      });
      
      categories = merged;
    } else {
      categories = await prisma.itemCategory.findMany({
        orderBy: [{ name: 'asc' }]
      });
    }
    
    return res.json({ success: true, data: categories });
  } catch (error) {
    console.error('Error listing categories:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch categories' });
  }
};

exports.create = async (req, res) => {
  try {
    const { name, itemTypes } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Category name is required' });
    
    const existing = await prisma.itemCategory.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } }
    });
    if (existing) return res.status(409).json({ success: false, message: 'Category already exists' });
    
    const category = await prisma.itemCategory.create({
      data: { name: name.toUpperCase(), itemTypes: itemTypes || [] }
    });
    
    return res.status(201).json({ success: true, data: category });
  } catch (error) {
    console.error('Error creating category:', error);
    return res.status(500).json({ success: false, message: 'Failed to create category' });
  }
};

exports.update = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, itemTypes } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Category name is required' });
    
    const category = await prisma.itemCategory.update({
      where: { id },
      data: { name: name.toUpperCase(), itemTypes: itemTypes || [] }
    });
    
    return res.json({ success: true, data: category });
  } catch (error) {
    console.error('Error updating category:', error);
    return res.status(500).json({ success: false, message: 'Failed to update category' });
  }
};

exports.remove = async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.itemCategory.delete({ where: { id } });
    return res.json({ success: true, message: 'Category deleted' });
  } catch (error) {
    console.error('Error deleting category:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete category' });
  }
};
