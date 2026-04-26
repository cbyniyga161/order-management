-- 订单生产管理系统 - 数据库初始化脚本

-- 删除已存在的表（反向顺序以避免外键冲突）
DROP TABLE IF EXISTS order_status_logs CASCADE;
DROP TABLE IF EXISTS packaging_accessories CASCADE;
DROP TABLE IF EXISTS production_materials CASCADE;
DROP TABLE IF EXISTS order_packagings CASCADE;
DROP TABLE IF EXISTS order_productions CASCADE;
DROP TABLE IF EXISTS order_designs CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS materials CASCADE;
DROP TABLE IF EXISTS material_categories CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- 创建用户角色枚举类型
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
        CREATE TYPE user_role AS ENUM ('admin', 'design', 'production', 'packaging');
    END IF;
END$$;

-- 创建订单状态枚举类型
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
        CREATE TYPE order_status AS ENUM (
            'pending_design', 
            'designing', 
            'pending_production', 
            'producing', 
            'pending_packaging', 
            'packaging', 
            'completed'
        );
    END IF;
END$$;

-- 创建计价单位枚举类型
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'pricing_unit') THEN
        CREATE TYPE pricing_unit AS ENUM (
            'weight_kg', 
            'weight_ton', 
            'area_m2', 
            'volume_m3', 
            'quantity_pcs', 
            'length_m'
        );
    END IF;
END$$;

-- 用户表
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(100) NOT NULL,
    role user_role NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 材料分类表
CREATE TABLE material_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    parent_id UUID REFERENCES material_categories(id),
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 材料表
CREATE TABLE materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(200) NOT NULL,
    category_id UUID NOT NULL REFERENCES material_categories(id),
    pricing_unit pricing_unit NOT NULL,
    unit_price DECIMAL(12, 2) NOT NULL,
    specifications JSONB,
    stock_quantity DECIMAL(10, 2) DEFAULT 0,
    supplier VARCHAR(200),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 订单表
CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_no VARCHAR(50) UNIQUE NOT NULL,
    customer_name VARCHAR(200) NOT NULL,
    customer_contact VARCHAR(200),
    product_image VARCHAR(500),
    size_spec VARCHAR(200),
    quantity INTEGER NOT NULL,
    unit_price DECIMAL(12, 2) NOT NULL,
    shipping_fee DECIMAL(12, 2) DEFAULT 0,
    total_amount DECIMAL(12, 2) NOT NULL,
    delivery_deadline DATE NOT NULL,
    custom_content TEXT,
    production_requirements TEXT,
    packaging_requirements TEXT,
    status order_status DEFAULT 'pending_design',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 订单设计记录表
CREATE TABLE order_designs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    designer_id UUID NOT NULL REFERENCES users(id),
    work_hours DECIMAL(4, 1) NOT NULL,
    remarks TEXT,
    design_files JSONB,
    completed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 订单生产记录表
CREATE TABLE order_productions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    operator_id UUID NOT NULL REFERENCES users(id),
    start_time TIMESTAMP,
    end_time TIMESTAMP,
    print_quantity INTEGER,
    print_time_per_unit DECIMAL(6, 2),
    remarks TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 生产材料使用表
CREATE TABLE production_materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    production_id UUID NOT NULL REFERENCES order_productions(id) ON DELETE CASCADE,
    material_id UUID NOT NULL REFERENCES materials(id),
    quantity_used DECIMAL(10, 2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 订单包装记录表
CREATE TABLE order_packagings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    operator_id UUID NOT NULL REFERENCES users(id),
    box_type VARCHAR(200),
    packaging_quantity INTEGER,
    completed_at TIMESTAMP,
    remarks TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 包装配件使用表
CREATE TABLE packaging_accessories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    packaging_id UUID NOT NULL REFERENCES order_packagings(id) ON DELETE CASCADE,
    accessory_name VARCHAR(200) NOT NULL,
    quantity INTEGER NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 订单状态变更日志表
CREATE TABLE order_status_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    from_status order_status NOT NULL,
    to_status order_status NOT NULL,
    operator_id UUID REFERENCES users(id),
    remarks TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 创建索引
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_delivery_deadline ON orders(delivery_deadline);
CREATE INDEX idx_orders_created_at ON orders(created_at);
CREATE INDEX idx_materials_category ON materials(category_id);
CREATE INDEX idx_order_status_logs_order ON order_status_logs(order_id);

-- 初始化管理员账号（密码: admin123）
INSERT INTO users (username, password_hash, name, role, is_active) 
VALUES ('admin', '$2b$10$YourHashedPasswordHere', '管理员', 'admin', true);

-- 初始化一些测试数据
INSERT INTO material_categories (name, sort_order) VALUES 
    ('纸张类', 1),
    ('油墨类', 2),
    ('配件类', 3);

-- 插入子分类
INSERT INTO material_categories (name, parent_id, sort_order) 
SELECT '铜版纸', id, 1 FROM material_categories WHERE name = '纸张类'
UNION ALL
SELECT '哑粉纸', id, 2 FROM material_categories WHERE name = '纸张类'
UNION ALL
SELECT '胶版纸', id, 3 FROM material_categories WHERE name = '纸张类';

INSERT INTO material_categories (name, parent_id, sort_order) 
SELECT 'CMYK油墨', id, 1 FROM material_categories WHERE name = '油墨类'
UNION ALL
SELECT '专色油墨', id, 2 FROM material_categories WHERE name = '油墨类';

INSERT INTO material_categories (name, parent_id, sort_order) 
SELECT '纸箱', id, 1 FROM material_categories WHERE name = '配件类'
UNION ALL
SELECT '胶带', id, 2 FROM material_categories WHERE name = '配件类'
UNION ALL
SELECT '泡沫', id, 3 FROM material_categories WHERE name = '配件类';

-- 插入示例材料
INSERT INTO materials (code, name, category_id, pricing_unit, unit_price, stock_quantity, specifications, supplier) 
SELECT 
    'PAPER-001', 
    '157g铜版纸', 
    mc.id, 
    'area_m2'::pricing_unit, 
    2.50, 
    10000, 
    '{"克重": "157g", "规格": "787*1092mm"}'::jsonb,
    'XX纸业'
FROM material_categories mc 
WHERE mc.name = '铜版纸';

INSERT INTO materials (code, name, category_id, pricing_unit, unit_price, stock_quantity, specifications, supplier) 
SELECT 
    'INK-001', 
    'CMYK四色油墨套装', 
    mc.id, 
    'quantity_pcs'::pricing_unit, 
    280.00, 
    50, 
    '{"容量": "1kg/色", "品牌": "XX牌"}'::jsonb,
    'XX油墨厂'
FROM material_categories mc 
WHERE mc.name = 'CMYK油墨';

-- 确认初始化完成
SELECT 'Database initialized successfully!' as status;
