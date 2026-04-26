import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { apiClient } from '@/lib/api-client';
import { useAuthStore } from '@/store/authStore';
import { Order } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, Save, Loader2 } from 'lucide-react';
import { PageTransition } from '@/components/PageTransition';
import { FadeIn } from '@/components/MotionPrimitives';
import { format } from 'date-fns';

export default function OrderEdit() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isAdmin } = useAuthStore();
  const isNew = !id || id === 'new';
  
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    customerName: '',
    customerContact: '',
    sizeSpec: '',
    quantity: '',
    unitPrice: '',
    shippingFee: '0',
    deliveryDeadline: format(new Date().setDate(new Date().getDate() + 7), 'yyyy-MM-dd'),
    customContent: '',
    productionRequirements: '',
    packagingRequirements: '',
  });

  useEffect(() => {
    if (!isNew && id) {
      fetchOrder();
    }
  }, [id]);

  const fetchOrder = async () => {
    try {
      const response = await apiClient.post('/orders/detail', { id });
      if (response.data.success) {
        const order: Order = response.data.data;
        setFormData({
          customerName: order.customerName,
          customerContact: order.customerContact || '',
          sizeSpec: order.sizeSpec || '',
          quantity: order.quantity.toString(),
          unitPrice: order.unitPrice.toString(),
          shippingFee: order.shippingFee.toString(),
          deliveryDeadline: format(new Date(order.deliveryDeadline), 'yyyy-MM-dd'),
          customContent: order.customContent || '',
          productionRequirements: order.productionRequirements || '',
          packagingRequirements: order.packagingRequirements || '',
        });
      }
    } catch (error) {
      console.error('Failed to fetch order:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // 验证
    if (!formData.customerName.trim()) {
      alert('请输入客户名称');
      return;
    }
    if (!formData.quantity || parseInt(formData.quantity) <= 0) {
      alert('请输入有效的数量');
      return;
    }
    if (!formData.unitPrice || parseFloat(formData.unitPrice) < 0) {
      alert('请输入有效的单价');
      return;
    }

    try {
      setSaving(true);
      
      const payload = {
        customerName: formData.customerName,
        customerContact: formData.customerContact || undefined,
        sizeSpec: formData.sizeSpec || undefined,
        quantity: parseInt(formData.quantity),
        unitPrice: parseFloat(formData.unitPrice),
        shippingFee: parseFloat(formData.shippingFee) || 0,
        deliveryDeadline: new Date(formData.deliveryDeadline).toISOString(),
        customContent: formData.customContent || undefined,
        productionRequirements: formData.productionRequirements || undefined,
        packagingRequirements: formData.packagingRequirements || undefined,
      };

      if (isNew) {
        const response = await apiClient.post('/orders/create', payload);
        if (response.data.success) {
          navigate(`/orders/${response.data.data.id}`);
        }
      } else {
        await apiClient.post('/orders/update', { id, ...payload });
        navigate(`/orders/${id}`);
      }
    } catch (error: any) {
      alert(error.response?.data?.error?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const calculateTotal = () => {
    const qty = parseInt(formData.quantity) || 0;
    const price = parseFloat(formData.unitPrice) || 0;
    const fee = parseFloat(formData.shippingFee) || 0;
    return (qty * price + fee).toLocaleString();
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

  return (
    <PageTransition>
      <div className="max-w-4xl mx-auto space-y-6">
        {/* 头部 */}
        <FadeIn>
          <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold">
                {isNew ? '新建订单' : '编辑订单'}
              </h1>
              <p className="text-muted-foreground text-sm">
                {isNew ? '创建新的生产订单' : '修改订单信息'}
              </p>
            </div>
          </div>
        </FadeIn>

        {/* 表单 */}
        <FadeIn delay={0.1}>
          <form onSubmit={handleSubmit}>
            <Card>
              <CardHeader>
                <CardTitle>订单信息</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* 客户信息 */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="customerName">
                      客户名称 <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="customerName"
                      value={formData.customerName}
                      onChange={(e) => setFormData({ ...formData, customerName: e.target.value })}
                      placeholder="请输入客户名称"
                      required
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="customerContact">联系方式</Label>
                    <Input
                      id="customerContact"
                      value={formData.customerContact}
                      onChange={(e) => setFormData({ ...formData, customerContact: e.target.value })}
                      placeholder="请输入联系方式"
                    />
                  </div>
                </div>

                {/* 产品信息 */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="sizeSpec">产品规格/尺码</Label>
                    <Input
                      id="sizeSpec"
                      value={formData.sizeSpec}
                      onChange={(e) => setFormData({ ...formData, sizeSpec: e.target.value })}
                      placeholder="如: 21cm x 29.7cm"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="quantity">
                      数量 <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="quantity"
                      type="number"
                      min="1"
                      value={formData.quantity}
                      onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                      placeholder="请输入数量"
                      required
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="deliveryDeadline">
                      交货日期 <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="deliveryDeadline"
                      type="date"
                      value={formData.deliveryDeadline}
                      onChange={(e) => setFormData({ ...formData, deliveryDeadline: e.target.value })}
                      required
                    />
                  </div>
                </div>

                {/* 价格信息 */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="unitPrice">
                      单价（元） <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="unitPrice"
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.unitPrice}
                      onChange={(e) => setFormData({ ...formData, unitPrice: e.target.value })}
                      placeholder="请输入单价"
                      required
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="shippingFee">运费（元）</Label>
                    <Input
                      id="shippingFee"
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.shippingFee}
                      onChange={(e) => setFormData({ ...formData, shippingFee: e.target.value })}
                      placeholder="请输入运费"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label>订单总价</Label>
                    <div className="h-10 flex items-center px-3 rounded-md border bg-muted">
                      <span className="text-lg font-semibold">¥{calculateTotal()}</span>
                    </div>
                  </div>
                </div>

                {/* 详细要求 */}
                <div className="grid gap-2">
                  <Label htmlFor="customContent">定制内容</Label>
                  <Textarea
                    id="customContent"
                    value={formData.customContent}
                    onChange={(e) => setFormData({ ...formData, customContent: e.target.value })}
                    placeholder="请描述定制内容、图案、颜色等要求"
                    rows={3}
                  />
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="productionRequirements">生产工艺要求</Label>
                  <Textarea
                    id="productionRequirements"
                    value={formData.productionRequirements}
                    onChange={(e) => setFormData({ ...formData, productionRequirements: e.target.value })}
                    placeholder="请描述印刷工艺、纸张要求等生产工艺要求"
                    rows={3}
                  />
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="packagingRequirements">包装要求</Label>
                  <Textarea
                    id="packagingRequirements"
                    value={formData.packagingRequirements}
                    onChange={(e) => setFormData({ ...formData, packagingRequirements: e.target.value })}
                    placeholder="请描述包装方式、配件要求等"
                    rows={3}
                  />
                </div>
              </CardContent>
            </Card>

            {/* 操作按钮 */}
            <div className="flex justify-end gap-4 mt-6">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate(-1)}
                disabled={saving}
              >
                取消
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    保存中...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 mr-2" />
                    保存
                  </>
                )}
              </Button>
            </div>
          </form>
        </FadeIn>
      </div>
    </PageTransition>
  );
}
