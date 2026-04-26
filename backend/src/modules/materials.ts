import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query, getClient } from '../config/database';
import { authenticateToken, requireRole } from './auth';

const router: Router = Router();

// 计价单位枚举
const PricingUnit = z.enum(['weight_kg', 'weight_ton', 'area_m2', 'volume_m3', 'quantity_pcs', 'length_m']);

// 材料分类Schema
const categorySchema = z.object({
  name: z.string().min(1, '分类名称不能为空'),
  parentId: z.string().uuid().optional().nullable(),
  sortOrder: z.number().default(0),
});

// 材料Schema
const materialSchema = z.object({
  code: z.string().min(1, '材料编号不能为空').max(50),
  name: z.string().min(1, '材料名称不能为空').max(200),
  categoryId: z.string().uuid('请选择分类'),
  pricingUnit: PricingUnit,
  unitPrice: z.number().min(0, '单价不能为负数'),
  specifications: z.record(z.string()).optional(),
  stockQuantity: z.number().min(0, '库存不能为负数').default(0),
  supplier: z.string().max(200).optional(),
});

// ============ 材料分类接口 ============

// 获取分类列表（树形结构）
router.post('/categories/list', authenticateToken, async (req: Request, res: Response) => {
  try {
    const result = await query(
      'SELECT id, name, parent_id, sort_order FROM material_categories ORDER BY sort_order, name'
    );

    // 构建树形结构
    const buildTree = (items: any[], parentId: string | null = null): any[] => {
      return items
        .filter(item => item.parent_id === parentId)
        .map(item => ({
          id: item.id,
          name: item.name,
          parentId: item.parent_id,
          sortOrder: item.sort_order,
          children: buildTree(items, item.id)
        }));
    };

    res.json({
      success: true,
      data: buildTree(result.rows)
    });
  } catch (error) {
    console.error('List categories error:', error);
    res.status(500).json({
      success: false,
      error: { message: '获取分类列表失败' }
    });
  }
});

// 创建分类
router.post('/categories/create', authenticateToken, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const data = categorySchema.parse(req.body);

    const result = await query(
      'INSERT INTO material_categories (name, parent_id, sort_order) VALUES ($1, $2, $3) RETURNING *',
      [data.name, data.parentId || null, data.sortOrder]
    );

    res.status(201).json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        error: { message: error.errors[0].message }
      });
    }
    console.error('Create category error:', error);
    res.status(500).json({
      success: false,
      error: { message: '创建分类失败' }
    });
  }
});

// 更新分类
router.post('/categories/update', authenticateToken, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { id } = req.body;
    if (!id) {
      return res.status(400).json({
        success: false,
        error: { message: '分类ID不能为空' }
      });
    }

    const data = categorySchema.partial().parse(req.body);
    const updates: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (data.name !== undefined) {
      updates.push(`name = $${paramIndex++}`);
      values.push(data.name);
    }
    if (data.parentId !== undefined) {
      updates.push(`parent_id = $${paramIndex++}`);
      values.push(data.parentId);
    }
    if (data.sortOrder !== undefined) {
      updates.push(`sort_order = $${paramIndex++}`);
      values.push(data.sortOrder);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: '没有要更新的字段' }
      });
    }

    values.push(id);
    const result = await query(
      `UPDATE material_categories SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { message: '分类不存在' }
      });
    }

    res.json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        error: { message: error.errors[0].message }
      });
    }
    console.error('Update category error:', error);
    res.status(500).json({
      success: false,
      error: { message: '更新分类失败' }
    });
  }
});

// 删除分类
router.post('/categories/delete', authenticateToken, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { id } = req.body;
    
    if (!id) {
      return res.status(400).json({
        success: false,
        error: { message: '分类ID不能为空' }
      });
    }

    // 检查是否有子分类
    const childCheck = await query('SELECT id FROM material_categories WHERE parent_id = $1 LIMIT 1', [id]);
    if (childCheck.rows.length > 0) {
      return res.status(400).json({
        success: false,
        error: { message: '该分类下有子分类，无法删除' }
      });
    }

    // 检查是否有关联的材料
    const materialCheck = await query('SELECT id FROM materials WHERE category_id = $1 LIMIT 1', [id]);
    if (materialCheck.rows.length > 0) {
      return res.status(400).json({
        success: false,
        error: { message: '该分类下有材料，无法删除' }
      });
    }

    const result = await query('DELETE FROM material_categories WHERE id = $1 RETURNING id', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { message: '分类不存在' }
      });
    }

    res.json({
      success: true,
      message: '删除成功'
    });
  } catch (error) {
    console.error('Delete category error:', error);
    res.status(500).json({
      success: false,
      error: { message: '删除分类失败' }
    });
  }
});

// ============ 材料接口 ============

// 获取材料列表
router.post('/list', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { categoryId, keyword, page = 1, pageSize = 20 } = req.body;
    
    let whereClause = 'WHERE 1=1';
    const params: any[] = [];
    let paramIndex = 1;

    if (categoryId) {
      whereClause += ` AND m.category_id = $${paramIndex++}`;
      params.push(categoryId);
    }

    if (keyword) {
      whereClause += ` AND (m.name ILIKE $${paramIndex} OR m.code ILIKE $${paramIndex})`;
      params.push(`%${keyword}%`);
      paramIndex++;
    }

    // 获取总数
    const countResult = await query(
      `SELECT COUNT(*) FROM materials m ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    // 获取数据
    const offset = (page - 1) * pageSize;
    const dataParams = [...params, pageSize, offset];
    const result = await query(
      `SELECT m.*, mc.name as category_name 
       FROM materials m 
       LEFT JOIN material_categories mc ON m.category_id = mc.id 
       ${whereClause}
       ORDER BY m.created_at DESC 
       LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
      dataParams
    );

    res.json({
      success: true,
      data: {
        list: result.rows,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize)
        }
      }
    });
  } catch (error) {
    console.error('List materials error:', error);
    res.status(500).json({
      success: false,
      error: { message: '获取材料列表失败' }
    });
  }
});

// 获取单个材料
router.post('/detail', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.body;
    
    if (!id) {
      return res.status(400).json({
        success: false,
        error: { message: '材料ID不能为空' }
      });
    }

    const result = await query(
      `SELECT m.*, mc.name as category_name 
       FROM materials m 
       LEFT JOIN material_categories mc ON m.category_id = mc.id 
       WHERE m.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { message: '材料不存在' }
      });
    }

    res.json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    console.error('Get material detail error:', error);
    res.status(500).json({
      success: false,
      error: { message: '获取材料详情失败' }
    });
  }
});

// 创建材料
router.post('/create', authenticateToken, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const data = materialSchema.parse(req.body);

    // 检查编号是否已存在
    const existing = await query('SELECT id FROM materials WHERE code = $1', [data.code]);
    if (existing.rows.length > 0) {
      return res.status(400).json({
        success: false,
        error: { message: '材料编号已存在' }
      });
    }

    const result = await query(
      `INSERT INTO materials (code, name, category_id, pricing_unit, unit_price, specifications, stock_quantity, supplier) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) 
       RETURNING *`,
      [
        data.code,
        data.name,
        data.categoryId,
        data.pricingUnit,
        data.unitPrice,
        data.specifications ? JSON.stringify(data.specifications) : null,
        data.stockQuantity,
        data.supplier
      ]
    );

    res.status(201).json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        error: { message: error.errors[0].message }
      });
    }
    console.error('Create material error:', error);
    res.status(500).json({
      success: false,
      error: { message: '创建材料失败' }
    });
  }
});

// 更新材料
router.post('/update', authenticateToken, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { id } = req.body;
    if (!id) {
      return res.status(400).json({
        success: false,
        error: { message: '材料ID不能为空' }
      });
    }

    const data = materialSchema.partial().parse(req.body);
    const updates: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (data.code !== undefined) {
      // 检查新编号是否与其他材料冲突
      const existing = await query('SELECT id FROM materials WHERE code = $1 AND id != $2', [data.code, id]);
      if (existing.rows.length > 0) {
        return res.status(400).json({
          success: false,
          error: { message: '材料编号已存在' }
        });
      }
      updates.push(`code = $${paramIndex++}`);
      values.push(data.code);
    }
    if (data.name !== undefined) {
      updates.push(`name = $${paramIndex++}`);
      values.push(data.name);
    }
    if (data.categoryId !== undefined) {
      updates.push(`category_id = $${paramIndex++}`);
      values.push(data.categoryId);
    }
    if (data.pricingUnit !== undefined) {
      updates.push(`pricing_unit = $${paramIndex++}`);
      values.push(data.pricingUnit);
    }
    if (data.unitPrice !== undefined) {
      updates.push(`unit_price = $${paramIndex++}`);
      values.push(data.unitPrice);
    }
    if (data.specifications !== undefined) {
      updates.push(`specifications = $${paramIndex++}`);
      values.push(JSON.stringify(data.specifications));
    }
    if (data.stockQuantity !== undefined) {
      updates.push(`stock_quantity = $${paramIndex++}`);
      values.push(data.stockQuantity);
    }
    if (data.supplier !== undefined) {
      updates.push(`supplier = $${paramIndex++}`);
      values.push(data.supplier);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: '没有要更新的字段' }
      });
    }

    values.push(id);
    const result = await query(
      `UPDATE materials SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { message: '材料不存在' }
      });
    }

    res.json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        error: { message: error.errors[0].message }
      });
    }
    console.error('Update material error:', error);
    res.status(500).json({
      success: false,
      error: { message: '更新材料失败' }
    });
  }
});

// 删除材料
router.post('/delete', authenticateToken, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { id } = req.body;
    
    if (!id) {
      return res.status(400).json({
        success: false,
        error: { message: '材料ID不能为空' }
      });
    }

    // 检查是否有关联的生产记录
    const usageCheck = await query('SELECT id FROM production_materials WHERE material_id = $1 LIMIT 1', [id]);
    if (usageCheck.rows.length > 0) {
      return res.status(400).json({
        success: false,
        error: { message: '该材料已被生产记录使用，无法删除' }
      });
    }

    const result = await query('DELETE FROM materials WHERE id = $1 RETURNING id', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { message: '材料不存在' }
      });
    }

    res.json({
      success: true,
      message: '删除成功'
    });
  } catch (error) {
    console.error('Delete material error:', error);
    res.status(500).json({
      success: false,
      error: { message: '删除材料失败' }
    });
  }
});

export default router;
