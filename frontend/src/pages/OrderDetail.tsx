import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { apiClient } from '@/lib/api-client';
import { useAuthStore } from '@/store/authStore';
import { 
  Order, 
  ORDER_STATUS_LABELS, 
  ORDER_STATUS_COLORS, 
  Material,
  PRICING_UNIT_LABELS 
} from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ArrowLeft,
  Calendar,
  User,
  Phone,
  Package,
  DollarSign,
  Clock,
  Save,
  Plus,
  Trash2,
} from 'lucide-react';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { PageTransition } from '@/components/PageTransition';
import { FadeIn } from '@/components/MotionPrimitives';
import { cn } from '@/lib/utils';

export default function OrderDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, isAdmin, canDesign, canProduce, canPackage } = useAuthStore();
  
  const [order, setOrder] = useState<Order | null>(null);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('basic');
  
  // 设计表单
  const [designForm, setDesignForm] = useState({
    workHours: '',
    remarks: '',
  });
  
  // 生产表单
  const [productionForm, setProductionForm] = useState({
    printQuantity: '',
    printTimePerUnit: '',
    remarks: '',
    materials: [] as { materialId: string; quantityUsed: string }[],
  });
  
  // 包装表单
  const [packagingForm, setPackagingForm] = useState({
    boxType: '',
    packagingQuantity: '',
    remarks: '',
    accessories: [] as { accessoryName: string; quantity: string }[],
  });

  useEffect(() => {
    if (id) {
      fetchOrderDetail();
      fetchMaterials();
    }
  }, [id]);

  const fetchOrderDetail = async () => {
    try {
      setLoading(true);
      const response = await apiClient.post('/orders/detail', { id });
      if (response.data.success) {
        const data = response.data.data;
        setOrder(data);
        
        // 初始化表单数据
        if (data.design) {
          setDesignForm({
            workHours: data.design.workHours?.toString() || '',
            remarks: data.design.remarks || '',
          });
        }
        if (data.production) {
          setProductionForm({
            printQuantity: data.production.printQuantity?.toString() || '',
            printTimePerUnit: data.production.printTimePerUnit?.toString() || '',
            remarks: data.production.remarks || '',
            materials: data.production.materials?.map((m: any) => ({
              materialId: m.materialId,
              quantityUsed: m.quantityUsed.toString(),
            })) || [],
          });
        }
        if (data.packaging) {
          setPackagingForm({
            boxType: data.packaging.boxType || '',
            packagingQuantity: data.packaging.packagingQuantity?.toString() || '',
            remarks: data.packaging.remarks || '',
            accessories: data.packaging.accessories?.map((a: any) => ({
              accessoryName: a.accessoryName,
              quantity: a.quantity.toString(),
            })) || [],
          });
        }
      }
    } catch (error) {
      console.error('Failed to fetch order:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchMaterials = async () => {
    try {
      const response = await apiClient.post('/materials/list', { pageSize: 1000 });
      if (response.data.success) {
        setMaterials(response.data.data.list);
      }
    } catch (error) {
      console.error('Failed to fetch materials:', error);
    }
  };

  const handleSaveDesign = async () => {
    if (!id) return;
    try {
      setSaving(true);
      await apiClient.post('/orders/design/save', {
        orderId: id,
        workHours: parseFloat(designForm.workHours) || 0,
        remarks: designForm.remarks,
      });
      await fetchOrderDetail();
      alert('保存成功');
    } catch (error: any) {
      alert(error.response?.data?.error?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProduction = async () => {
    if (!id) return;
    try {
      setSaving(true);
      await apiClient.post('/orders/production/save', {
        orderId: id,
        printQuantity: parseInt(productionForm.printQuantity) || undefined,
        printTimePerUnit: parseFloat(productionForm.printTimePerUnit) || undefined,
        remarks: productionForm.remarks,
        materials: productionForm.materials
          .filter(m => m.materialId && m.quantityUsed)
          .map(m => ({
            materialId: m.materialId,
            quantityUsed: parseFloat(m.quantityUsed),
          })),
      });
      await fetchOrderDetail();
      alert('保存成功');
    } catch (error: any) {
      alert(error.response?.data?.error?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePackaging = async () => {
    if (!id) return;
    try {
      setSaving(true);
      await apiClient.post('/orders/packaging/save', {
        orderId: id,
        boxType: packagingForm.boxType,
        packagingQuantity: parseInt(packagingForm.packagingQuantity) || undefined,
        remarks: packagingForm.remarks,
        accessories: packagingForm.accessories
          .filter(a => a.accessoryName && a.quantity)
          .map(a => ({
            accessoryName: a.accessoryName,
            quantity: parseInt(a.quantity),
          })),
      });
      await fetchOrderDetail();
      alert('保存成功');
    } catch (error: any) {
      alert(error.response?.data?.error?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!id) return;
    try {
      await apiClient.post('/orders/update-status', { id, status: newStatus });
      await fetchOrderDetail();
    } catch (error: any) {
      alert(error.response?.data?.error?.message || '操作失败');
    }
  };

  if (loading) {
    return (
      <PageTransition>
        <div className="flex items-center justify-center h-64">
          <p className="text-muted-foreground">加载中...</p>
        </div>
      </PageTransition>
    );
  }

  if (!order) {
    return (
      <PageTransition>
        <div className="flex flex-col items-center justify-center h-64">
          <p className="text-muted-foreground">订单不存在</p>
          <Button variant="outline" className="mt-4" onClick={() => navigate('/orders')}>
            返回列表
          </Button>
        </div>
      </PageTransition>
    );
  }

  const canEditDesign = canDesign() && ['pending_design', 'designing'].includes(order.status);
  const canEditProduction = canProduce() && ['pending_production', 'producing'].includes(order.status);
  const canEditPackaging = canPackage() && ['pending_packaging', 'packaging'].includes(order.status);

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* 头部 */}
        <FadeIn>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-4">
              <Button variant="outline" size="icon" onClick={() => navigate('/orders')}>
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <div>
                <h1 className="text-2xl font-bold">订单详情</h1>
                <p className="text-muted-foreground text-sm">{order.orderNo}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge className={cn(ORDER_STATUS_COLORS[order.status], 'text-sm px-3 py-1')}>
                {ORDER_STATUS_LABELS[order.status]}
              </Badge>
              {(isAdmin() || order.status === 'pending_design') && (
                <Button variant="outline" onClick={() => navigate(`/orders/${id}/edit`)}>
                  编辑
                </Button>
              )}
            </div>
          </div>
        </FadeIn>

        {/* 基本信息卡片 */}
        <FadeIn delay={0.1}>
          <Card>
            <CardContent className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="flex items-start gap-3">
                  <User className="w-5 h-5 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-sm text-muted-foreground">客户名称</p>
                    <p className="font-medium">{order.customerName}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Phone className="w-5 h-5 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-sm text-muted-foreground">联系方式</p>
                    <p className="font-medium">{order.customerContact || '-'}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Calendar className="w-5 h-5 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-sm text-muted-foreground">交货日期</p>
                    <p className="font-medium">
                      {format(new Date(order.deliveryDeadline), 'yyyy年MM月dd日', { locale: zhCN })}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <DollarSign className="w-5 h-5 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-sm text-muted-foreground">订单金额</p>
                    <p className="font-medium text-lg">¥{Number(order.totalAmount).toLocaleString()}</p>
                  </div>
                </div>
              </div>
              
              <Separator className="my-6" />
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <p className="text-sm text-muted-foreground mb-1">产品规格</p>
                  <p>{order.sizeSpec || '-'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground mb-1">数量</p>
                  <p>{order.quantity} 件</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground mb-1">单价</p>
                  <p>¥{Number(order.unitPrice).toLocaleString()}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </FadeIn>

        {/* Tabs */}
        <FadeIn delay={0.2}>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid w-full grid-cols-4 lg:w-auto">
              <TabsTrigger value="basic">基本信息</TabsTrigger>
              <TabsTrigger value="design">设计记录</TabsTrigger>
              <TabsTrigger value="production">生产记录</TabsTrigger>
              <TabsTrigger value="packaging">包装记录</TabsTrigger>
            </TabsList>

            {/* 基本信息 */}
            <TabsContent value="basic" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>定制内容</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="whitespace-pre-wrap">{order.customContent || '无'}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>生产工艺要求</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="whitespace-pre-wrap">{order.productionRequirements || '无'}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>包装要求</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="whitespace-pre-wrap">{order.packagingRequirements || '无'}</p>
                </CardContent>
              </Card>
            </TabsContent>

            {/* 设计记录 */}
            <TabsContent value="design">
              <Card>
                <CardHeader>
                  <CardTitle>设计记录</CardTitle>
                  <CardDescription>
                    {order.design?.designerName && `设计员: ${order.design.designerName}`}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {canEditDesign ? (
                    <>
                      <div className="grid gap-2">
                        <Label htmlFor="workHours">设计工时（小时）</Label>
                        <Input
                          id="workHours"
                          type="number"
                          step="0.5"
                          value={designForm.workHours}
                          onChange={(e) => setDesignForm({ ...designForm, workHours: e.target.value })}
                          placeholder="请输入设计工时"
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="designRemarks">设计备注</Label>
                        <Textarea
                          id="designRemarks"
                          value={designForm.remarks}
                          onChange={(e) => setDesignForm({ ...designForm, remarks: e.target.value })}
                          placeholder="请输入设计备注"
                          rows={4}
                        />
                      </div>
                      <Button onClick={handleSaveDesign} disabled={saving}>
                        <Save className="w-4 h-4 mr-2" />
                        {saving ? '保存中...' : '保存设计记录'}
                      </Button>
                    </>
                  ) : order.design ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-sm text-muted-foreground">设计工时</p>
                          <p className="font-medium">{order.design.workHours} 小时</p>
                        </div>
                        {order.design.completedAt && (
                          <div>
                            <p className="text-sm text-muted-foreground">完成时间</p>
                            <p className="font-medium">
                              {format(new Date(order.design.completedAt), 'yyyy-MM-dd HH:mm')}
                            </p>
                          </div>
                        )}
                      </div>
                      <div>
                        <p className="text-sm text-muted-foreground">设计备注</p>
                        <p className="whitespace-pre-wrap">{order.design.remarks || '无'}</p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-muted-foreground text-center py-8">暂无设计记录</p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* 生产记录 */}
            <TabsContent value="production">
              <Card>
                <CardHeader>
                  <CardTitle>生产记录</CardTitle>
                  <CardDescription>
                    {order.production?.operatorName && `操作员: ${order.production.operatorName}`}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {canEditProduction ? (
                    <>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="grid gap-2">
                          <Label htmlFor="printQuantity">印刷数量</Label>
                          <Input
                            id="printQuantity"
                            type="number"
                            value={productionForm.printQuantity}
                            onChange={(e) => setProductionForm({ ...productionForm, printQuantity: e.target.value })}
                            placeholder="请输入印刷数量"
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor="printTime">单板印刷时间（分钟）</Label>
                          <Input
                            id="printTime"
                            type="number"
                            step="0.1"
                            value={productionForm.printTimePerUnit}
                            onChange={(e) => setProductionForm({ ...productionForm, printTimePerUnit: e.target.value })}
                            placeholder="请输入单板印刷时间"
                          />
                        </div>
                      </div>
                      
                      <Separator />
                      
                      <div>
                        <Label className="mb-2 block">材料使用</Label>
                        {productionForm.materials.map((m, index) => (
                          <div key={index} className="flex gap-2 mb-2">
                            <Select
                              value={m.materialId}
                              onValueChange={(value) => {
                                const newMaterials = [...productionForm.materials];
                                newMaterials[index].materialId = value;
                                setProductionForm({ ...productionForm, materials: newMaterials });
                              }}
                            >
                              <SelectTrigger className="flex-1">
                                <SelectValue placeholder="选择材料" />
                              </SelectTrigger>
                              <SelectContent>
                                {materials.map((mat) => (
                                  <SelectItem key={mat.id} value={mat.id}>
                                    {mat.code} - {mat.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Input
                              type="number"
                              step="0.01"
                              placeholder="用量"
                              value={m.quantityUsed}
                              onChange={(e) => {
                                const newMaterials = [...productionForm.materials];
                                newMaterials[index].quantityUsed = e.target.value;
                                setProductionForm({ ...productionForm, materials: newMaterials });
                              }}
                              className="w-24"
                            />
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                const newMaterials = productionForm.materials.filter((_, i) => i !== index);
                                setProductionForm({ ...productionForm, materials: newMaterials });
                              }}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        ))}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setProductionForm({
                            ...productionForm,
                            materials: [...productionForm.materials, { materialId: '', quantityUsed: '' }]
                          })}
                        >
                          <Plus className="w-4 h-4 mr-1" />
                          添加材料
                        </Button>
                      </div>
                      
                      <div className="grid gap-2">
                        <Label htmlFor="productionRemarks">生产备注</Label>
                        <Textarea
                          id="productionRemarks"
                          value={productionForm.remarks}
                          onChange={(e) => setProductionForm({ ...productionForm, remarks: e.target.value })}
                          placeholder="请输入生产备注"
                          rows={3}
                        />
                      </div>
                      
                      <Button onClick={handleSaveProduction} disabled={saving}>
                        <Save className="w-4 h-4 mr-2" />
                        {saving ? '保存中...' : '保存生产记录'}
                      </Button>
                    </>
                  ) : order.production ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-3 gap-4">
                        <div>
                          <p className="text-sm text-muted-foreground">印刷数量</p>
                          <p className="font-medium">{order.production.printQuantity || '-'} 件</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">单板印刷时间</p>
                          <p className="font-medium">{order.production.printTimePerUnit || '-'} 分钟</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">生产耗时</p>
                          <p className="font-medium">
                            {order.production.startTime && order.production.endTime
                              ? `${Math.round((new Date(order.production.endTime).getTime() - new Date(order.production.startTime).getTime()) / 60000)} 分钟`
                              : '-'}
                          </p>
                        </div>
                      </div>
                      
                      {order.production.materials?.length > 0 && (
                        <>
                          <Separator />
                          <div>
                            <p className="text-sm text-muted-foreground mb-2">材料使用</p>
                            <div className="space-y-1">
                              {order.production.materials.map((m: any) => (
                                <div key={m.id} className="flex justify-between text-sm">
                                  <span>{m.materialCode} - {m.materialName}</span>
                                  <span>{m.quantityUsed} {PRICING_UNIT_LABELS[m.pricingUnit as keyof typeof PRICING_UNIT_LABELS]}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </>
                      )}
                      
                      {order.production.remarks && (
                        <>
                          <Separator />
                          <div>
                            <p className="text-sm text-muted-foreground">生产备注</p>
                            <p className="whitespace-pre-wrap">{order.production.remarks}</p>
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <p className="text-muted-foreground text-center py-8">暂无生产记录</p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* 包装记录 */}
            <TabsContent value="packaging">
              <Card>
                <CardHeader>
                  <CardTitle>包装记录</CardTitle>
                  <CardDescription>
                    {order.packaging?.operatorName && `操作员: ${order.packaging.operatorName}`}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {canEditPackaging ? (
                    <>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="grid gap-2">
                          <Label htmlFor="boxType">纸箱规格</Label>
                          <Input
                            id="boxType"
                            value={packagingForm.boxType}
                            onChange={(e) => setPackagingForm({ ...packagingForm, boxType: e.target.value })}
                            placeholder="请输入纸箱规格"
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor="packagingQuantity">包装数量</Label>
                          <Input
                            id="packagingQuantity"
                            type="number"
                            value={packagingForm.packagingQuantity}
                            onChange={(e) => setPackagingForm({ ...packagingForm, packagingQuantity: e.target.value })}
                            placeholder="请输入包装数量"
                          />
                        </div>
                      </div>
                      
                      <Separator />
                      
                      <div>
                        <Label className="mb-2 block">配件使用</Label>
                        {packagingForm.accessories.map((a, index) => (
                          <div key={index} className="flex gap-2 mb-2">
                            <Input
                              placeholder="配件名称"
                              value={a.accessoryName}
                              onChange={(e) => {
                                const newAccessories = [...packagingForm.accessories];
                                newAccessories[index].accessoryName = e.target.value;
                                setPackagingForm({ ...packagingForm, accessories: newAccessories });
                              }}
                              className="flex-1"
                            />
                            <Input
                              type="number"
                              placeholder="数量"
                              value={a.quantity}
                              onChange={(e) => {
                                const newAccessories = [...packagingForm.accessories];
                                newAccessories[index].quantity = e.target.value;
                                setPackagingForm({ ...packagingForm, accessories: newAccessories });
                              }}
                              className="w-24"
                            />
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                const newAccessories = packagingForm.accessories.filter((_, i) => i !== index);
                                setPackagingForm({ ...packagingForm, accessories: newAccessories });
                              }}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        ))}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setPackagingForm({
                            ...packagingForm,
                            accessories: [...packagingForm.accessories, { accessoryName: '', quantity: '' }]
                          })}
                        >
                          <Plus className="w-4 h-4 mr-1" />
                          添加配件
                        </Button>
                      </div>
                      
                      <div className="grid gap-2">
                        <Label htmlFor="packagingRemarks">包装备注</Label>
                        <Textarea
                          id="packagingRemarks"
                          value={packagingForm.remarks}
                          onChange={(e) => setPackagingForm({ ...packagingForm, remarks: e.target.value })}
                          placeholder="请输入包装备注"
                          rows={3}
                        />
                      </div>
                      
                      <Button onClick={handleSavePackaging} disabled={saving}>
                        <Save className="w-4 h-4 mr-2" />
                        {saving ? '保存中...' : '保存包装记录'}
                      </Button>
                    </>
                  ) : order.packaging ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-sm text-muted-foreground">纸箱规格</p>
                          <p className="font-medium">{order.packaging.boxType || '-'}</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">包装数量</p>
                          <p className="font-medium">{order.packaging.packagingQuantity || '-'} 件</p>
                        </div>
                      </div>
                      
                      {order.packaging.accessories?.length > 0 && (
                        <>
                          <Separator />
                          <div>
                            <p className="text-sm text-muted-foreground mb-2">配件使用</p>
                            <div className="space-y-1">
                              {order.packaging.accessories.map((a: any) => (
                                <div key={a.id} className="flex justify-between text-sm">
                                  <span>{a.accessoryName}</span>
                                  <span>{a.quantity}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </>
                      )}
                      
                      {order.packaging.remarks && (
                        <>
                          <Separator />
                          <div>
                            <p className="text-sm text-muted-foreground">包装备注</p>
                            <p className="whitespace-pre-wrap">{order.packaging.remarks}</p>
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <p className="text-muted-foreground text-center py-8">暂无包装记录</p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </FadeIn>
      </div>
    </PageTransition>
  );
}
