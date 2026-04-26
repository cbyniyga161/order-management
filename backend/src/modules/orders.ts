import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query, getClient } from '../config/database';
import { authenticateToken, requireRole } from './auth';

const router: Router = Router();

// 订单状态枚举
const OrderStatus = z.enum([
  'pending_design',
  'designing',
  'pending_production',
  'producing',
  'pending_packaging',
  'packaging',
  'completed'
]);

// 订单基础信息Schema
const orderSchema = z.object({
  customerName: z.string().min(1, '客户名称不能为空').max(200),
  customerContact: z.string().max(200).optional(),
  productImage: z.string().optional(),
  sizeSpec: z.string().max(200).optional(),
  quantity: z.number().int().min(1, '数量必须大于0'),
  unitPrice: z.number().min(0, '单价不能为负数'),
  shippingFee: z.number().min(0, '运费不能为负数').default(0),
  deliveryDeadline: z.string().datetime(),
  customContent: z.string().optional(),
  productionRequirements: z.string().optional(),
  packagingRequirements: z.string().optional(),
});

// 设计记录Schema
const designSchema = z.object({
  orderId: z.string().uuid(),
  workHours: z.number().min(0, '工时不能为负数'),
  remarks: z.string().optional(),
  designFiles: z.array(z.string()).optional(),
});

// 生产材料使用Schema
const productionMaterialSchema = z.object({
  materialId: z.string().uuid(),
  quantityUsed: z.number().min(0, '用量不能为负数'),
});

// 生产记录Schema
const productionSchema = z.object({
  orderId: z.string().uuid(),
  printQuantity: z.number().int().min(0).optional(),
  printTimePerUnit: z.number().min(0).optional(),
  materials: z.array(productionMaterialSchema).optional(),
  remarks: z.string().optional(),
});

// 包装配件Schema
const accessorySchema = z.object({
  accessoryName: z.string().min(1),
  quantity: z.number().int().min(1),
});

// 包装记录Schema
const packagingSchema = z.object({
  orderId: z.string().uuid(),
  boxType: z.string().optional(),
  packagingQuantity: z.number().int().min(0).optional(),
  accessories: z.array(accessorySchema).optional(),
  remarks: z.string().optional(),
});

// 生成订单编号
const generateOrderNo = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const random = Math.floor(1000 + Math.random() * 9000);
  return `ORD${year}${month}${day}${random}`;
};

// ============ 订单基础接口 ============

// 获取订单列表
router.post('/list', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { 
      keyword, 
      status, 
      dateFrom, 
      dateTo, 
      page = 1, 
      pageSize = 20 
    } = req.body;
    
    let whereClause = 'WHERE 1=1';
    const params: any[] = [];
    let paramIndex = 1;

    if (keyword) {
      whereClause += ` AND (o.order_no ILIKE $${paramIndex} OR o.customer_name ILIKE $${paramIndex})`;
      params.push(`%${keyword}%`);
      paramIndex++;
    }

    if (status) {
      whereClause += ` AND o.status = $${paramIndex++}`;
      params.push(status);
    }

    if (dateFrom) {
      whereClause += ` AND o.delivery_deadline >= $${paramIndex++}`;
      params.push(dateFrom);
    }

    if (dateTo) {
      whereClause += ` AND o.delivery_deadline <= $${paramIndex++}`;
      params.push(dateTo);
    }

    // 获取总数
    const countResult = await query(
      `SELECT COUNT(*) FROM orders o ${whereClause}`,
      params
    );
    const total = parseInt(countResult.rows[0].count);

    // 获取数据
    const offset = (page - 1) * pageSize;
    const dataParams = [...params, pageSize, offset];
    const result = await query(
      `SELECT o.*, 
        od.work_hours as design_hours,
        op.print_quantity, op.start_time as production_start, op.end_time as production_end,
        opr.box_type, opr.completed_at as packaging_completed
       FROM orders o 
       LEFT JOIN order_designs od ON o.id = od.order_id
       LEFT JOIN order_productions op ON o.id = op.order_id
       LEFT JOIN order_packagings opr ON o.id = opr.order_id
       ${whereClause}
       ORDER BY o.created_at DESC 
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
    console.error('List orders error:', error);
    res.status(500).json({
      success: false,
      error: { message: '获取订单列表失败' }
    });
  }
});

// 获取订单详情
router.post('/detail', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.body;
    
    if (!id) {
      return res.status(400).json({
        success: false,
        error: { message: '订单ID不能为空' }
      });
    }

    // 获取订单基础信息
    const orderResult = await query('SELECT * FROM orders WHERE id = $1', [id]);
    
    if (orderResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { message: '订单不存在' }
      });
    }

    const order = orderResult.rows[0];

    // 获取设计记录
    const designResult = await query(
      `SELECT od.*, u.name as designer_name 
       FROM order_designs od 
       LEFT JOIN users u ON od.designer_id = u.id 
       WHERE od.order_id = $1`,
      [id]
    );

    // 获取生产记录
    const productionResult = await query(
      `SELECT op.*, u.name as operator_name 
       FROM order_productions op 
       LEFT JOIN users u ON op.operator_id = u.id 
       WHERE op.order_id = $1`,
      [id]
    );

    // 获取生产使用的材料
    let productionMaterials: any[] = [];
    if (productionResult.rows.length > 0) {
      const productionId = productionResult.rows[0].id;
      const pmResult = await query(
        `SELECT pm.*, m.name as material_name, m.code as material_code, m.pricing_unit
         FROM production_materials pm
         JOIN materials m ON pm.material_id = m.id
         WHERE pm.production_id = $1`,
        [productionId]
      );
      productionMaterials = pmResult.rows;
    }

    // 获取包装记录
    const packagingResult = await query(
      `SELECT opr.*, u.name as operator_name 
       FROM order_packagings opr 
       LEFT JOIN users u ON opr.operator_id = u.id 
       WHERE opr.order_id = $1`,
      [id]
    );

    // 获取包装使用的配件
    let packagingAccessories: any[] = [];
    if (packagingResult.rows.length > 0) {
      const packagingId = packagingResult.rows[0].id;
      const paResult = await query(
        'SELECT * FROM packaging_accessories WHERE packaging_id = $1',
        [packagingId]
      );
      packagingAccessories = paResult.rows;
    }

    // 获取状态变更日志
    const logsResult = await query(
      `SELECT osl.*, u.name as operator_name
       FROM order_status_logs osl
       LEFT JOIN users u ON osl.operator_id = u.id
       WHERE osl.order_id = $1
       ORDER BY osl.created_at DESC`,
      [id]
    );

    res.json({
      success: true,
      data: {
        ...order,
        design: designResult.rows[0] || null,
        production: productionResult.rows[0] ? {
          ...productionResult.rows[0],
          materials: productionMaterials
        } : null,
        packaging: packagingResult.rows[0] ? {
          ...packagingResult.rows[0],
          accessories: packagingAccessories
        } : null,
        statusLogs: logsResult.rows
      }
    });
  } catch (error) {
    console.error('Get order detail error:', error);
    res.status(500).json({
      success: false,
      error: { message: '获取订单详情失败' }
    });
  }
});

// 创建订单
router.post('/create', authenticateToken, async (req: Request, res: Response) => {
  try {
    const data = orderSchema.parse(req.body);
    
    // 计算总价
    const totalAmount = data.unitPrice * data.quantity + data.shippingFee;
    
    // 生成订单编号
    const orderNo = generateOrderNo();

    const result = await query(
      `INSERT INTO orders (
        order_no, customer_name, customer_contact, product_image, size_spec,
        quantity, unit_price, shipping_fee, total_amount, delivery_deadline,
        custom_content, production_requirements, packaging_requirements
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *`,
      [
        orderNo,
        data.customerName,
        data.customerContact,
        data.productImage,
        data.sizeSpec,
        data.quantity,
        data.unitPrice,
        data.shippingFee,
        totalAmount,
        data.deliveryDeadline,
        data.customContent,
        data.productionRequirements,
        data.packagingRequirements
      ]
    );

    // 记录状态变更日志
    await query(
      'INSERT INTO order_status_logs (order_id, from_status, to_status, operator_id, remarks) VALUES ($1, $2, $3, $4, $5)',
      [result.rows[0].id, 'pending_design', 'pending_design', (req as any).user.userId, '创建订单']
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
    console.error('Create order error:', error);
    res.status(500).json({
      success: false,
      error: { message: '创建订单失败' }
    });
  }
});

// 更新订单基础信息
router.post('/update', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.body;
    if (!id) {
      return res.status(400).json({
        success: false,
        error: { message: '订单ID不能为空' }
      });
    }

    const data = orderSchema.partial().parse(req.body);
    const updates: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    // 检查订单状态，只有待设计状态可以修改基础信息
    const statusCheck = await query('SELECT status FROM orders WHERE id = $1', [id]);
    if (statusCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { message: '订单不存在' }
      });
    }
    
    // 只有管理员可以修改非待设计状态的订单
    if (statusCheck.rows[0].status !== 'pending_design' && (req as any).user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: { message: '订单已进入生产流程，无法修改基础信息' }
      });
    }

    if (data.customerName !== undefined) {
      updates.push(`customer_name = $${paramIndex++}`);
      values.push(data.customerName);
    }
    if (data.customerContact !== undefined) {
      updates.push(`customer_contact = $${paramIndex++}`);
      values.push(data.customerContact);
    }
    if (data.productImage !== undefined) {
      updates.push(`product_image = $${paramIndex++}`);
      values.push(data.productImage);
    }
    if (data.sizeSpec !== undefined) {
      updates.push(`size_spec = $${paramIndex++}`);
      values.push(data.sizeSpec);
    }
    if (data.quantity !== undefined) {
      updates.push(`quantity = $${paramIndex++}`);
      values.push(data.quantity);
    }
    if (data.unitPrice !== undefined) {
      updates.push(`unit_price = $${paramIndex++}`);
      values.push(data.unitPrice);
    }
    if (data.shippingFee !== undefined) {
      updates.push(`shipping_fee = $${paramIndex++}`);
      values.push(data.shippingFee);
    }
    if (data.deliveryDeadline !== undefined) {
      updates.push(`delivery_deadline = $${paramIndex++}`);
      values.push(data.deliveryDeadline);
    }
    if (data.customContent !== undefined) {
      updates.push(`custom_content = $${paramIndex++}`);
      values.push(data.customContent);
    }
    if (data.productionRequirements !== undefined) {
      updates.push(`production_requirements = $${paramIndex++}`);
      values.push(data.productionRequirements);
    }
    if (data.packagingRequirements !== undefined) {
      updates.push(`packaging_requirements = $${paramIndex++}`);
      values.push(data.packagingRequirements);
    }

    // 如果更新了数量或单价或运费，重新计算总价
    if (data.quantity !== undefined || data.unitPrice !== undefined || data.shippingFee !== undefined) {
      const current = await query('SELECT quantity, unit_price, shipping_fee FROM orders WHERE id = $1', [id]);
      const qty = data.quantity ?? current.rows[0].quantity;
      const price = data.unitPrice ?? current.rows[0].unit_price;
      const fee = data.shippingFee ?? current.rows[0].shipping_fee;
      updates.push(`total_amount = $${paramIndex++}`);
      values.push(qty * price + fee);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: '没有要更新的字段' }
      });
    }

    values.push(id);
    const result = await query(
      `UPDATE orders SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
      values
    );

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
    console.error('Update order error:', error);
    res.status(500).json({
      success: false,
      error: { message: '更新订单失败' }
    });
  }
});

// 删除订单
router.post('/delete', authenticateToken, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { id } = req.body;
    
    if (!id) {
      return res.status(400).json({
        success: false,
        error: { message: '订单ID不能为空' }
      });
    }

    const result = await query('DELETE FROM orders WHERE id = $1 RETURNING id', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { message: '订单不存在' }
      });
    }

    res.json({
      success: true,
      message: '删除成功'
    });
  } catch (error) {
    console.error('Delete order error:', error);
    res.status(500).json({
      success: false,
      error: { message: '删除订单失败' }
    });
  }
});

// ============ 订单状态流转 ============

// 更新订单状态
router.post('/update-status', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { id, status, remarks } = req.body;
    
    if (!id || !status) {
      return res.status(400).json({
        success: false,
        error: { message: '订单ID和状态不能为空' }
      });
    }

    // 验证状态值
    const validStatus = OrderStatus.parse(status);

    // 获取当前订单状态
    const orderResult = await query('SELECT status FROM orders WHERE id = $1', [id]);
    if (orderResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { message: '订单不存在' }
      });
    }

    const currentStatus = orderResult.rows[0].status;
    const userRole = (req as any).user.role;

    // 验证状态流转权限
    const validTransitions: Record<string, string[]> = {
      'pending_design': ['designing'],
      'designing': ['pending_production'],
      'pending_production': ['producing'],
      'producing': ['pending_packaging'],
      'pending_packaging': ['packaging'],
      'packaging': ['completed'],
      'completed': []
    };

    // 检查状态流转是否有效
    if (!validTransitions[currentStatus]?.includes(validStatus)) {
      return res.status(400).json({
        success: false,
        error: { message: `无效的状态流转: ${currentStatus} -> ${validStatus}` }
      });
    }

    // 检查角色权限
    const rolePermissions: Record<string, string[]> = {
      'designing': ['design', 'admin'],
      'pending_production': ['design', 'admin'],
      'producing': ['production', 'admin'],
      'pending_packaging': ['production', 'admin'],
      'packaging': ['packaging', 'admin'],
      'completed': ['packaging', 'admin']
    };

    if (!rolePermissions[validStatus]?.includes(userRole)) {
      return res.status(403).json({
        success: false,
        error: { message: '您没有权限进行此操作' }
      });
    }

    // 更新订单状态
    await query('UPDATE orders SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [validStatus, id]);

    // 记录状态变更日志
    await query(
      'INSERT INTO order_status_logs (order_id, from_status, to_status, operator_id, remarks) VALUES ($1, $2, $3, $4, $5)',
      [id, currentStatus, validStatus, (req as any).user.userId, remarks || '']
    );

    res.json({
      success: true,
      message: '状态更新成功'
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        error: { message: '无效的订单状态' }
      });
    }
    console.error('Update status error:', error);
    res.status(500).json({
      success: false,
      error: { message: '更新状态失败' }
    });
  }
});

// ============ 设计环节 ============

// 保存设计记录
router.post('/design/save', authenticateToken, requireRole('design', 'admin'), async (req: Request, res: Response) => {
  try {
    const data = designSchema.parse(req.body);
    const designerId = (req as any).user.userId;

    // 检查订单是否存在且状态正确
    const orderCheck = await query('SELECT status FROM orders WHERE id = $1', [data.orderId]);
    if (orderCheck.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { message: '订单不存在' }
      });
    }

    const orderStatus = orderCheck.rows[0].status;
    if (orderStatus !== 'pending_design' && orderStatus !== 'designing') {
      return res.status(400).json({
        success: false,
        error: { message: '订单当前状态无法填写设计记录' }
      });
    }

    // 检查是否已有设计记录
    const existing = await query('SELECT id FROM order_designs WHERE order_id = $1', [data.orderId]);

    let result;
    if (existing.rows.length > 0) {
      // 更新
      result = await query(
        `UPDATE order_designs SET 
          designer_id = $1, work_hours = $2, remarks = $3, design_files = $4, completed_at = $5
         WHERE order_id = $6
         RETURNING *`,
        [
          designerId,
          data.workHours,
          data.remarks || null,
          data.designFiles ? JSON.stringify(data.designFiles) : null,
          orderStatus === 'designing' ? new Date() : null,
          data.orderId
        ]
      );
    } else {
      // 插入
      result = await query(
        `INSERT INTO order_designs (order_id, designer_id, work_hours, remarks, design_files, completed_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
          data.orderId,
          designerId,
          data.workHours,
          data.remarks || null,
          data.designFiles ? JSON.stringify(data.designFiles) : null,
          orderStatus === 'designing' ? new Date() : null
        ]
      );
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
    console.error('Save design error:', error);
    res.status(500).json({
      success: false,
      error: { message: '保存设计记录失败' }
    });
  }
});

// ============ 生产环节 ============

// 保存生产记录
router.post('/production/save', authenticateToken, requireRole('production', 'admin'), async (req: Request, res: Response) => {
  const client = await getClient();
  
  try {
    await client.query('BEGIN');
    
    const data = productionSchema.parse(req.body);
    const operatorId = (req as any).user.userId;

    // 检查订单状态
    const orderCheck = await client.query('SELECT status FROM orders WHERE id = $1', [data.orderId]);
    if (orderCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        error: { message: '订单不存在' }
      });
    }

    const orderStatus = orderCheck.rows[0].status;
    if (orderStatus !== 'pending_production' && orderStatus !== 'producing') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        error: { message: '订单当前状态无法填写生产记录' }
      });
    }

    // 检查是否已有生产记录
    const existing = await client.query('SELECT id FROM order_productions WHERE order_id = $1', [data.orderId]);

    let productionId;
    if (existing.rows.length > 0) {
      productionId = existing.rows[0].id;
      await client.query(
        `UPDATE order_productions SET 
          operator_id = $1, print_quantity = $2, print_time_per_unit = $3, remarks = $4
         WHERE id = $5`,
        [
          operatorId,
          data.printQuantity || null,
          data.printTimePerUnit || null,
          data.remarks || null,
          productionId
        ]
      );
    } else {
      const insertResult = await client.query(
        `INSERT INTO order_productions (order_id, operator_id, print_quantity, print_time_per_unit, remarks)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [
          data.orderId,
          operatorId,
          data.printQuantity || null,
          data.printTimePerUnit || null,
          data.remarks || null
        ]
      );
      productionId = insertResult.rows[0].id;
    }

    // 保存材料使用记录
    if (data.materials && data.materials.length > 0) {
      // 删除旧记录
      await client.query('DELETE FROM production_materials WHERE production_id = $1', [productionId]);

      // 插入新记录
      for (const material of data.materials) {
        await client.query(
          'INSERT INTO production_materials (production_id, material_id, quantity_used) VALUES ($1, $2, $3)',
          [productionId, material.materialId, material.quantityUsed]
        );

        // 扣减库存
        await client.query(
          'UPDATE materials SET stock_quantity = stock_quantity - $1 WHERE id = $2',
          [material.quantityUsed, material.materialId]
        );
      }
    }

    await client.query('COMMIT');

    res.json({
      success: true,
      message: '保存生产记录成功'
    });
  } catch (error) {
    await client.query('ROLLBACK');
    
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        error: { message: error.errors[0].message }
      });
    }
    console.error('Save production error:', error);
    res.status(500).json({
      success: false,
      error: { message: '保存生产记录失败' }
    });
  } finally {
    client.release();
  }
});

// 开始生产
router.post('/production/start', authenticateToken, requireRole('production', 'admin'), async (req: Request, res: Response) => {
  try {
    const { orderId } = req.body;
    
    if (!orderId) {
      return res.status(400).json({
        success: false,
        error: { message: '订单ID不能为空' }
      });
    }

    await query(
      'UPDATE order_productions SET start_time = CURRENT_TIMESTAMP WHERE order_id = $1',
      [orderId]
    );

    res.json({
      success: true,
      message: '生产开始'
    });
  } catch (error) {
    console.error('Start production error:', error);
    res.status(500).json({
      success: false,
      error: { message: '开始生产失败' }
    });
  }
});

// 完成生产
router.post('/production/complete', authenticateToken, requireRole('production', 'admin'), async (req: Request, res: Response) => {
  try {
    const { orderId } = req.body;
    
    if (!orderId) {
      return res.status(400).json({
        success: false,
        error: { message: '订单ID不能为空' }
      });
    }

    await query(
      'UPDATE order_productions SET end_time = CURRENT_TIMESTAMP WHERE order_id = $1',
      [orderId]
    );

    res.json({
      success: true,
      message: '生产完成'
    });
  } catch (error) {
    console.error('Complete production error:', error);
    res.status(500).json({
      success: false,
      error: { message: '完成生产失败' }
    });
  }
});

// ============ 包装环节 ============

// 保存包装记录
router.post('/packaging/save', authenticateToken, requireRole('packaging', 'admin'), async (req: Request, res: Response) => {
  const client = await getClient();
  
  try {
    await client.query('BEGIN');
    
    const data = packagingSchema.parse(req.body);
    const operatorId = (req as any).user.userId;

    // 检查订单状态
    const orderCheck = await client.query('SELECT status FROM orders WHERE id = $1', [data.orderId]);
    if (orderCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        success: false,
        error: { message: '订单不存在' }
      });
    }

    const orderStatus = orderCheck.rows[0].status;
    if (orderStatus !== 'pending_packaging' && orderStatus !== 'packaging') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        error: { message: '订单当前状态无法填写包装记录' }
      });
    }

    // 检查是否已有包装记录
    const existing = await client.query('SELECT id FROM order_packagings WHERE order_id = $1', [data.orderId]);

    let packagingId;
    if (existing.rows.length > 0) {
      packagingId = existing.rows[0].id;
      await client.query(
        `UPDATE order_packagings SET 
          operator_id = $1, box_type = $2, packaging_quantity = $3, remarks = $4
         WHERE id = $5`,
        [
          operatorId,
          data.boxType || null,
          data.packagingQuantity || null,
          data.remarks || null,
          packagingId
        ]
      );
    } else {
      const insertResult = await client.query(
        `INSERT INTO order_packagings (order_id, operator_id, box_type, packaging_quantity, remarks)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [
          data.orderId,
          operatorId,
          data.boxType || null,
          data.packagingQuantity || null,
          data.remarks || null
        ]
      );
      packagingId = insertResult.rows[0].id;
    }

    // 保存配件使用记录
    if (data.accessories && data.accessories.length > 0) {
      // 删除旧记录
      await client.query('DELETE FROM packaging_accessories WHERE packaging_id = $1', [packagingId]);

      // 插入新记录
      for (const accessory of data.accessories) {
        await client.query(
          'INSERT INTO packaging_accessories (packaging_id, accessory_name, quantity) VALUES ($1, $2, $3)',
          [packagingId, accessory.accessoryName, accessory.quantity]
        );
      }
    }

    await client.query('COMMIT');

    res.json({
      success: true,
      message: '保存包装记录成功'
    });
  } catch (error) {
    await client.query('ROLLBACK');
    
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        error: { message: error.errors[0].message }
      });
    }
    console.error('Save packaging error:', error);
    res.status(500).json({
      success: false,
      error: { message: '保存包装记录失败' }
    });
  } finally {
    client.release();
  }
});

// 完成包装
router.post('/packaging/complete', authenticateToken, requireRole('packaging', 'admin'), async (req: Request, res: Response) => {
  try {
    const { orderId } = req.body;
    
    if (!orderId) {
      return res.status(400).json({
        success: false,
        error: { message: '订单ID不能为空' }
      });
    }

    await query(
      'UPDATE order_packagings SET completed_at = CURRENT_TIMESTAMP WHERE order_id = $1',
      [orderId]
    );

    res.json({
      success: true,
      message: '包装完成'
    });
  } catch (error) {
    console.error('Complete packaging error:', error);
    res.status(500).json({
      success: false,
      error: { message: '完成包装失败' }
    });
  }
});

// ============ 数据统计接口 ============

// 获取看板统计数据
router.post('/dashboard/stats', authenticateToken, async (req: Request, res: Response) => {
  try {
    // 订单总数
    const totalOrdersResult = await query('SELECT COUNT(*) FROM orders');
    const totalOrders = parseInt(totalOrdersResult.rows[0].count);

    // 本月新增订单
    const currentMonth = new Date().toISOString().slice(0, 7);
    const monthOrdersResult = await query(
      "SELECT COUNT(*) FROM orders WHERE to_char(created_at, 'YYYY-MM') = $1",
      [currentMonth]
    );
    const monthOrders = parseInt(monthOrdersResult.rows[0].count);

    // 订单总金额
    const totalAmountResult = await query('SELECT COALESCE(SUM(total_amount), 0) FROM orders');
    const totalAmount = parseFloat(totalAmountResult.rows[0].coalesce);

    // 各状态订单数
    const statusResult = await query(
      'SELECT status, COUNT(*) FROM orders GROUP BY status'
    );
    const statusCounts: Record<string, number> = {};
    statusResult.rows.forEach((row: any) => {
      statusCounts[row.status] = parseInt(row.count);
    });

    // 临近发货的订单（3天内）
    const urgentResult = await query(
      `SELECT * FROM orders 
       WHERE delivery_deadline <= CURRENT_DATE + INTERVAL '3 days'
       AND delivery_deadline >= CURRENT_DATE
       AND status != 'completed'
       ORDER BY delivery_deadline ASC
       LIMIT 10`
    );

    // 逾期订单
    const overdueResult = await query(
      `SELECT * FROM orders 
       WHERE delivery_deadline < CURRENT_DATE
       AND status != 'completed'
       ORDER BY delivery_deadline ASC`
    );

    res.json({
      success: true,
      data: {
        totalOrders,
        monthOrders,
        totalAmount,
        statusCounts,
        urgentOrders: urgentResult.rows,
        overdueOrders: overdueResult.rows
      }
    });
  } catch (error) {
    console.error('Get dashboard stats error:', error);
    res.status(500).json({
      success: false,
      error: { message: '获取统计数据失败' }
    });
  }
});

// 获取订单趋势数据
router.post('/dashboard/trends', authenticateToken, async (req: Request, res: Response) => {
  try {
    const { months = 6 } = req.body;
    
    const result = await query(
      `SELECT 
        to_char(created_at, 'YYYY-MM') as month,
        COUNT(*) as count,
        COALESCE(SUM(total_amount), 0) as amount
       FROM orders
       WHERE created_at >= CURRENT_DATE - INTERVAL '${months} months'
       GROUP BY to_char(created_at, 'YYYY-MM')
       ORDER BY month ASC`
    );

    res.json({
      success: true,
      data: result.rows
    });
  } catch (error) {
    console.error('Get trends error:', error);
    res.status(500).json({
      success: false,
      error: { message: '获取趋势数据失败' }
    });
  }
});

export default router;
