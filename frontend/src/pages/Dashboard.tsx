import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { DashboardStats, OrderTrend, ORDER_STATUS_LABELS, ORDER_STATUS_COLORS } from '@/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  ShoppingCart, 
  DollarSign, 
  TrendingUp, 
  AlertTriangle, 
  Clock,
  Calendar
} from 'lucide-react';
import { PageTransition } from '@/components/PageTransition';
import { FadeIn } from '@/components/MotionPrimitives';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [trends, setTrends] = useState<OrderTrend[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [statsRes, trendsRes] = await Promise.all([
        apiClient.post('/orders/dashboard/stats', {}),
        apiClient.post('/orders/dashboard/trends', { months: 6 }),
      ]);

      if (statsRes.data.success) {
        setStats(statsRes.data.data);
      }
      if (trendsRes.data.success) {
        setTrends(trendsRes.data.data);
      }
    } catch (err: any) {
      setError(err.response?.data?.error?.message || '获取数据失败');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <PageTransition>
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <Card key={i}>
                <CardContent className="p-6">
                  <Skeleton className="h-8 w-24 mb-2" />
                  <Skeleton className="h-10 w-16" />
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardContent className="p-6">
                <Skeleton className="h-64 w-full" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-6">
                <Skeleton className="h-64 w-full" />
              </CardContent>
            </Card>
          </div>
        </div>
      </PageTransition>
    );
  }

  if (error) {
    return (
      <PageTransition>
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>错误</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      </PageTransition>
    );
  }

  const urgentCount = stats?.urgentOrders.length || 0;
  const overdueCount = stats?.overdueOrders.length || 0;

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* 页面标题 */}
        <FadeIn>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">数据看板</h1>
            <p className="text-muted-foreground mt-1">
              实时监控订单生产进度与关键指标
            </p>
          </div>
        </FadeIn>

        {/* 预警提示 */}
        {(urgentCount > 0 || overdueCount > 0) && (
          <FadeIn delay={0.1}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {overdueCount > 0 && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>逾期订单提醒</AlertTitle>
                  <AlertDescription>
                    有 <strong>{overdueCount}</strong> 个订单已逾期，请尽快处理
                  </AlertDescription>
                </Alert>
              )}
              {urgentCount > 0 && (
                <Alert className="border-orange-500 bg-orange-50">
                  <Clock className="h-4 w-4 text-orange-600" />
                  <AlertTitle className="text-orange-800">临近发货提醒</AlertTitle>
                  <AlertDescription className="text-orange-700">
                    有 <strong>{urgentCount}</strong> 个订单将在3天内发货
                  </AlertDescription>
                </Alert>
              )}
            </div>
          </FadeIn>
        )}

        {/* 核心指标卡片 */}
        <FadeIn delay={0.1}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">订单总数</p>
                    <p className="text-3xl font-bold mt-2">{stats?.totalOrders || 0}</p>
                  </div>
                  <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center">
                    <ShoppingCart className="w-6 h-6 text-primary" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">本月新增</p>
                    <p className="text-3xl font-bold mt-2">{stats?.monthOrders || 0}</p>
                  </div>
                  <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
                    <TrendingUp className="w-6 h-6 text-green-600" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">订单总金额</p>
                    <p className="text-3xl font-bold mt-2">
                      ¥{(stats?.totalAmount || 0).toLocaleString()}
                    </p>
                  </div>
                  <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                    <DollarSign className="w-6 h-6 text-blue-600" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">待处理订单</p>
                    <p className="text-3xl font-bold mt-2">
                      {(stats?.statusCounts?.pending_design || 0) + 
                       (stats?.statusCounts?.pending_production || 0) +
                       (stats?.statusCounts?.pending_packaging || 0)}
                    </p>
                  </div>
                  <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center">
                    <Clock className="w-6 h-6 text-orange-600" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </FadeIn>

        {/* 状态分布和趋势 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 订单状态分布 */}
          <FadeIn delay={0.2}>
            <Card>
              <CardHeader>
                <CardTitle>订单状态分布</CardTitle>
                <CardDescription>各状态订单数量统计</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {Object.entries(stats?.statusCounts || {}).map(([status, count]) => (
                    <div key={status} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Badge className={ORDER_STATUS_COLORS[status as keyof typeof ORDER_STATUS_COLORS]}>
                          {ORDER_STATUS_LABELS[status as keyof typeof ORDER_STATUS_LABELS]}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="w-32 h-2 bg-secondary rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-primary rounded-full"
                            style={{ 
                              width: `${stats?.totalOrders ? (count / stats.totalOrders) * 100 : 0}%` 
                            }}
                          />
                        </div>
                        <span className="text-sm font-medium w-8 text-right">{count}</span>
                      </div>
                    </div>
                  ))}
                  {Object.keys(stats?.statusCounts || {}).length === 0 && (
                    <p className="text-muted-foreground text-center py-8">暂无数据</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </FadeIn>

          {/* 订单趋势 */}
          <FadeIn delay={0.3}>
            <Card>
              <CardHeader>
                <CardTitle>订单趋势</CardTitle>
                <CardDescription>近6个月订单数量变化</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {trends.map((trend) => (
                    <div key={trend.month} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-muted-foreground" />
                        <span className="text-sm">{trend.month}</span>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-sm text-muted-foreground">
                          ¥{Number(trend.amount).toLocaleString()}
                        </span>
                        <Badge variant="secondary">{trend.count}单</Badge>
                      </div>
                    </div>
                  ))}
                  {trends.length === 0 && (
                    <p className="text-muted-foreground text-center py-8">暂无数据</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </FadeIn>
        </div>

        {/* 临近发货订单 */}
        {(stats?.urgentOrders.length || 0) > 0 && (
          <FadeIn delay={0.4}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-orange-500" />
                  临近发货订单
                </CardTitle>
                <CardDescription>3天内需要发货的订单</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">订单号</th>
                        <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">客户</th>
                        <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">状态</th>
                        <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">交货日期</th>
                        <th className="text-right py-3 px-4 text-sm font-medium text-muted-foreground">金额</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats?.urgentOrders.map((order) => (
                        <tr key={order.id} className="border-b hover:bg-muted/50">
                          <td className="py-3 px-4 text-sm">{order.orderNo}</td>
                          <td className="py-3 px-4 text-sm">{order.customerName}</td>
                          <td className="py-3 px-4">
                            <Badge className={ORDER_STATUS_COLORS[order.status]}>
                              {ORDER_STATUS_LABELS[order.status]}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-sm">
                            {format(new Date(order.deliveryDeadline), 'MM-dd', { locale: zhCN })}
                          </td>
                          <td className="py-3 px-4 text-sm text-right">
                            ¥{Number(order.totalAmount).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </FadeIn>
        )}
      </div>
    </PageTransition>
  );
}
