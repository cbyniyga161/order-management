import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { query } from '../config/database';
import { authenticateToken, requireRole } from './auth';

const router: Router = Router();

// 用户角色
const UserRole = z.enum(['admin', 'design', 'production', 'packaging']);

// 创建用户请求验证Schema
const createUserSchema = z.object({
  username: z.string().min(3, '用户名至少3个字符').max(50),
  password: z.string().min(6, '密码至少6个字符'),
  name: z.string().min(1, '姓名不能为空').max(100),
  role: UserRole,
});

// 更新用户请求验证Schema
const updateUserSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  role: UserRole.optional(),
  isActive: z.boolean().optional(),
});

// 获取所有用户（仅管理员）
router.post('/list', authenticateToken, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const result = await query(
      'SELECT id, username, name, role, is_active, created_at FROM users ORDER BY created_at DESC'
    );

    res.json({
      success: true,
      data: result.rows
    });
  } catch (error) {
    console.error('List users error:', error);
    res.status(500).json({
      success: false,
      error: { message: '获取用户列表失败' }
    });
  }
});

// 创建用户（仅管理员）
router.post('/create', authenticateToken, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { username, password, name, role } = createUserSchema.parse(req.body);

    // 检查用户名是否已存在
    const existingUser = await query('SELECT id FROM users WHERE username = $1', [username]);
    if (existingUser.rows.length > 0) {
      return res.status(400).json({
        success: false,
        error: { message: '用户名已存在' }
      });
    }

    // 加密密码
    const passwordHash = await bcrypt.hash(password, 10);

    // 创建用户
    const result = await query(
      'INSERT INTO users (username, password_hash, name, role) VALUES ($1, $2, $3, $4) RETURNING id, username, name, role, is_active, created_at',
      [username, passwordHash, name, role]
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
    console.error('Create user error:', error);
    res.status(500).json({
      success: false,
      error: { message: '创建用户失败' }
    });
  }
});

// 更新用户（仅管理员）
router.post('/update', authenticateToken, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { id } = req.body;
    if (!id) {
      return res.status(400).json({
        success: false,
        error: { message: '用户ID不能为空' }
      });
    }

    const updateData = updateUserSchema.parse(req.body);
    const updates: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (updateData.name !== undefined) {
      updates.push(`name = $${paramIndex++}`);
      values.push(updateData.name);
    }
    if (updateData.role !== undefined) {
      updates.push(`role = $${paramIndex++}`);
      values.push(updateData.role);
    }
    if (updateData.isActive !== undefined) {
      updates.push(`is_active = $${paramIndex++}`);
      values.push(updateData.isActive);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: '没有要更新的字段' }
      });
    }

    values.push(id);
    const result = await query(
      `UPDATE users SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING id, username, name, role, is_active`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { message: '用户不存在' }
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
    console.error('Update user error:', error);
    res.status(500).json({
      success: false,
      error: { message: '更新用户失败' }
    });
  }
});

// 重置密码（仅管理员）
router.post('/reset-password', authenticateToken, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { id, newPassword } = req.body;
    
    if (!id || !newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        error: { message: '用户ID和新密码不能为空，且密码至少6个字符' }
      });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    
    const result = await query(
      'UPDATE users SET password_hash = $1 WHERE id = $2 RETURNING id',
      [passwordHash, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { message: '用户不存在' }
      });
    }

    res.json({
      success: true,
      message: '密码重置成功'
    });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({
      success: false,
      error: { message: '重置密码失败' }
    });
  }
});

// 删除用户（仅管理员）
router.post('/delete', authenticateToken, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { id } = req.body;
    
    if (!id) {
      return res.status(400).json({
        success: false,
        error: { message: '用户ID不能为空' }
      });
    }

    const result = await query('DELETE FROM users WHERE id = $1 RETURNING id', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: { message: '用户不存在' }
      });
    }

    res.json({
      success: true,
      message: '删除成功'
    });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({
      success: false,
      error: { message: '删除用户失败' }
    });
  }
});

export default router;
