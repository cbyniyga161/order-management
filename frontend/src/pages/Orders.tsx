import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '@/lib/api-client';
import { useAuthStore } from '@/store/authStore';
import { Order, ORDER_STATUS_LABELS, ORDER_STATUS_COLORS, OrderStatus } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import {
  Search,
  Plus,
  MoreHorizontal,
  Eye,
  Edit,
  Trash2,
  ArrowRight,
  Package,
} from 'lucide-react';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { PageTransition } from '@/components/PageTransition';
import { FadeIn } from '@/components/MotionPrimitives';
import { cn } from '@/lib/utils';

const statusOptions = [
  { value: 'all', label: '全部状态' },
  ...Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => ({ value, label })),
];

export default function Orders() {
  const navigate = useNavigate();
  const { isAdmin, canDesign, canProduce, canPackage } = useAuthStore();
  
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    fetchOrders();
  }, [page, status]);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const response = await apiClient.post('/orders/list', {
        keyword: keyword || undefined,
        status: status !== 'all' ? status : undefined,
        page,
        pageSize,
      });

      if (response.data.success) {
        setOrders(response.data.data.list);
        setTotal(response.data.data.pagination.total);
      }
    } catch (error) {
      console.error('Failed to fetch orders:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = () => {
    setPage(1);
    fetchOrders();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这个订单吗？')) return;
    
    try {
      await apiClient.post('/orders/delete', { id });
      fetchOrders();
    } catch (error) {
      console.error('Failed to delete order:', error);
    }
  };

  const handleStatusChange = async (id: string, newStatus: OrderStatus) => {
    try {
      await apiClient.post('/orders/update-status', { id, status: newStatus });
      fetchOrders();
    } catch (error: any) {
      alert(error.response?.data?.error?.message || '操作失败');
    }
  };

  const getNextStatus = (currentStatus: OrderStatus): { status: OrderStatus; label: string } | null => {
    const transitions: Record<OrderStatus, { status: OrderStatus; label: string } | null> = {
      pending_design: { status: 'designing', label: '开始设计' },
      designing: { status: 'pending_production', label: '设计完成' },
      pending_production: { status: 'producing', label: '开始生产' },
      producing: { status: 'pending_packaging', label: '生产完成' },
      pending_packaging: { status: 'packaging', label: '开始包装' },
      packaging: { status: 'completed', label: '包装完成' },
      completed: null,
    };
    return transitions[currentStatus];
  };

  const canAdvanceStatus = (order: Order): boolean => {
    const next = getNextStatus(order.status);
    if (!next) return false;
    
    switch (order.status) {
      case 'pending_design':
      case 'designing':
        return canDesign();
      case 'pending_production':
      case 'producing':
        return canProduce();
      case 'pending_packaging':
      case 'packaging':
        return canPackage();
      default:
        return false;
    }
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* 页面标题 */}
        <FadeIn>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">订单管理</h1>
              <p className="text-muted-foreground mt-1">
                管理所有订单，跟踪生产进度
              </p>
            </div>
            <Button onClick={() => navigate('/orders/new')}>
              <Plus className="w-4 h-4 mr-2" />
              新建订单
            </Button>
          </div>
        </FadeIn>

        {/* 搜索和筛选 */}
        <FadeIn delay={0.1}>
          <Card>
            <CardContent className="p-4">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="搜索订单号或客户名称..."
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    className="pl-9"
                  />
                </div>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger className="w-full sm:w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {statusOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button variant="secondary" onClick={handleSearch}>
                  搜索
                </Button>
              </div>
            </CardContent>
          </Card>
        </FadeIn>

        {/* 订单列表 */}
        <FadeIn delay={0.2}>
          <Card>
            <CardHeader className="pb-0">
              <CardTitle className="text-lg font-medium">
                订单列表 <span className="text-muted-foreground text-sm">(共 {total} 条)</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>订单号</TableHead>
                      <TableHead>客户</TableHead>
                      <TableHead>状态</TableHead>
                      <TableHead>数量</TableHead>
                      <TableHead>金额</TableHead>
                      <TableHead>交货日期</TableHead>
                      <TableHead className="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8">
                          加载中...
                        </TableCell>
                      </TableRow>
                    ) : orders.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                          <Package className="w-12 h-12 mx-auto mb-3 text-muted-foreground/50" />
                          暂无订单数据
                        </TableCell>
                      </TableRow>
                    ) : (
                      orders.map((order) => (
                        <TableRow key={order.id} className="group">
                          <TableCell className="font-medium">
                            {order.orderNo}
                          </TableCell>
                          <TableCell>{order.customerName}</TableCell>
                          <TableCell>
                            <Badge className={cn(ORDER_STATUS_COLORS[order.status])}>
                              {ORDER_STATUS_LABELS[order.status]}
                            </Badge>
                          </TableCell>
                          <TableCell>{order.quantity}</TableCell>
                          <TableCell>¥{Number(order.totalAmount).toLocaleString()}</TableCell>
                          <TableCell>
                            {format(new Date(order.deliveryDeadline), 'yyyy-MM-dd')}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-2">
                              {canAdvanceStatus(order) && (
                                <Button
                                  size="sm"
                                  variant="default"
                                  onClick={() => {
                                    const next = getNextStatus(order.status);
                                    if (next) handleStatusChange(order.id, next.status);
                                  }}
                                >
                                  {getNextStatus(order.status)?.label}
                                  <ArrowRight className="w-3 h-3 ml-1" />
                                </Button>
                              )}
                              
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon">
                                    <MoreHorizontal className="w-4 h-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => navigate(`/orders/${order.id}`)}>
                                    <Eye className="w-4 h-4 mr-2" />
                                    查看详情
                                  </DropdownMenuItem>
                                  {(isAdmin() || order.status === 'pending_design') && (
                                    <DropdownMenuItem onClick={() => navigate(`/orders/${order.id}/edit`)}>
                                      <Edit className="w-4 h-4 mr-2" />
                                      编辑
                                    </DropdownMenuItem>
                                  )}
                                  {isAdmin() && (
                                    <DropdownMenuItem 
                                      onClick={() => handleDelete(order.id)}
                                      className="text-destructive"
                                    >
                                      <Trash2 className="w-4 h-4 mr-2" />
                                      删除
                                    </DropdownMenuItem>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* 分页 */}
              {totalPages > 1 && (
                <div className="mt-4 flex justify-center">
                  <Pagination>
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious 
                          onClick={() => setPage(p => Math.max(1, p - 1))}
                          className={page === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                        />
                      </PaginationItem>
                      {[...Array(totalPages)].map((_, i) => (
                        <PaginationItem key={i + 1}>
                          <PaginationLink
                            onClick={() => setPage(i + 1)}
                            isActive={page === i + 1}
                            className="cursor-pointer"
                          >
                            {i + 1}
                          </PaginationLink>
                        </PaginationItem>
                      ))}
                      <PaginationItem>
                        <PaginationNext 
                          onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                          className={page === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
              )}
            </CardContent>
          </Card>
        </FadeIn>
      </div>
    </PageTransition>
  );
}
