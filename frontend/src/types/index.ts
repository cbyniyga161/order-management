// 用户角色
export type UserRole = 'admin' | 'design' | 'production' | 'packaging';

// 订单状态
export type OrderStatus = 
  | 'pending_design' 
  | 'designing' 
  | 'pending_production' 
  | 'producing' 
  | 'pending_packaging' 
  | 'packaging' 
  | 'completed';

// 计价单位
export type PricingUnit = 
  | 'weight_kg' 
  | 'weight_ton' 
  | 'area_m2' 
  | 'volume_m3' 
  | 'quantity_pcs' 
  | 'length_m';

// 用户
export interface User {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

// 材料分类
export interface MaterialCategory {
  id: string;
  name: string;
  parentId: string | null;
  sortOrder: number;
  children?: MaterialCategory[];
}

// 材料
export interface Material {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  categoryName?: string;
  pricingUnit: PricingUnit;
  unitPrice: number;
  specifications: Record<string, string> | null;
  stockQuantity: number;
  supplier: string | null;
  createdAt: string;
  updatedAt: string;
}

// 订单
export interface Order {
  id: string;
  orderNo: string;
  customerName: string;
  customerContact: string | null;
  productImage: string | null;
  sizeSpec: string | null;
  quantity: number;
  unitPrice: number;
  shippingFee: number;
  totalAmount: number;
  deliveryDeadline: string;
  customContent: string | null;
  productionRequirements: string | null;
  packagingRequirements: string | null;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  // 关联数据
  design?: OrderDesign;
  production?: OrderProduction;
  packaging?: OrderPackaging;
  statusLogs?: OrderStatusLog[];
}

// 订单设计记录
export interface OrderDesign {
  id: string;
  orderId: string;
  designerId: string;
  designerName?: string;
  workHours: number;
  remarks: string | null;
  designFiles: string[] | null;
  completedAt: string | null;
  createdAt: string;
}

// 生产材料使用
export interface ProductionMaterial {
  id: string;
  productionId: string;
  materialId: string;
  materialName?: string;
  materialCode?: string;
  pricingUnit?: PricingUnit;
  quantityUsed: number;
}

// 订单生产记录
export interface OrderProduction {
  id: string;
  orderId: string;
  operatorId: string;
  operatorName?: string;
  startTime: string | null;
  endTime: string | null;
  printQuantity: number | null;
  printTimePerUnit: number | null;
  remarks: string | null;
  materials: ProductionMaterial[];
  createdAt: string;
}

// 包装配件
export interface PackagingAccessory {
  id: string;
  packagingId: string;
  accessoryName: string;
  quantity: number;
}

// 订单包装记录
export interface OrderPackaging {
  id: string;
  orderId: string;
  operatorId: string;
  operatorName?: string;
  boxType: string | null;
  packagingQuantity: number | null;
  accessories: PackagingAccessory[];
  completedAt: string | null;
  remarks: string | null;
  createdAt: string;
}

// 订单状态日志
export interface OrderStatusLog {
  id: string;
  orderId: string;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  operatorId: string | null;
  operatorName?: string;
  remarks: string | null;
  createdAt: string;
}

// 看板统计数据
export interface DashboardStats {
  totalOrders: number;
  monthOrders: number;
  totalAmount: number;
  statusCounts: Record<OrderStatus, number>;
  urgentOrders: Order[];
  overdueOrders: Order[];
}

// 订单趋势数据
export interface OrderTrend {
  month: string;
  count: number;
  amount: number;
}

// 分页数据
export interface PaginationData<T> {
  list: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

// API响应
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    message: string;
  };
  message?: string;
}

// 状态标签映射
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_design: '待设计',
  designing: '设计中',
  pending_production: '待生产',
  producing: '生产中',
  pending_packaging: '待包装',
  packaging: '包装中',
  completed: '已完成',
};

// 状态颜色映射
export const ORDER_STATUS_COLORS: Record<OrderStatus, string> = {
  pending_design: 'bg-gray-100 text-gray-800',
  designing: 'bg-blue-100 text-blue-800',
  pending_production: 'bg-yellow-100 text-yellow-800',
  producing: 'bg-orange-100 text-orange-800',
  pending_packaging: 'bg-purple-100 text-purple-800',
  packaging: 'bg-indigo-100 text-indigo-800',
  completed: 'bg-green-100 text-green-800',
};

// 计价单位标签
export const PRICING_UNIT_LABELS: Record<PricingUnit, string> = {
  weight_kg: '千克',
  weight_ton: '吨',
  area_m2: '平方米',
  volume_m3: '立方米',
  quantity_pcs: '个/张',
  length_m: '米',
};

// 角色标签
export const ROLE_LABELS: Record<UserRole, string> = {
  admin: '管理员',
  design: '设计部门',
  production: '生产部门',
  packaging: '包装部门',
};
