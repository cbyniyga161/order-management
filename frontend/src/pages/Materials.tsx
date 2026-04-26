import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { useAuthStore } from '@/store/authStore';
import { Material, MaterialCategory, PRICING_UNIT_LABELS, PricingUnit } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Plus, Edit, Trash2, Package, Search } from 'lucide-react';
import { PageTransition } from '@/components/PageTransition';
import { FadeIn } from '@/components/MotionPrimitives';

const pricingUnits: { value: PricingUnit; label: string }[] = [
  { value: 'weight_kg', label: '千克' },
  { value: 'weight_ton', label: '吨' },
  { value: 'area_m2', label: '平方米' },
  { value: 'volume_m3', label: '立方米' },
  { value: 'quantity_pcs', label: '个/张' },
  { value: 'length_m', label: '米' },
];

export default function Materials() {
  const { isAdmin } = useAuthStore();
  
  const [materials, setMaterials] = useState<Material[]>([]);
  const [categories, setCategories] = useState<MaterialCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<Material | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    categoryId: '',
    pricingUnit: 'quantity_pcs' as PricingUnit,
    unitPrice: '',
    stockQuantity: '0',
    supplier: '',
    specifications: {} as Record<string, string>,
  });

  useEffect(() => {
    fetchMaterials();
    fetchCategories();
  }, []);

  const fetchMaterials = async () => {
    try {
      setLoading(true);
      const response = await apiClient.post('/materials/list', {
        keyword: keyword || undefined,
        categoryId: selectedCategory !== 'all' ? selectedCategory : undefined,
        pageSize: 1000,
      });
      if (response.data.success) {
        setMaterials(response.data.data.list);
      }
    } catch (error) {
      console.error('Failed to fetch materials:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const response = await apiClient.post('/materials/categories/list', {});
      if (response.data.success) {
        setCategories(response.data.data);
      }
    } catch (error) {
      console.error('Failed to fetch categories:', error);
    }
  };

  const handleSearch = () => {
    fetchMaterials();
  };

  const resetForm = () => {
    setFormData({
      code: '',
      name: '',
      categoryId: '',
      pricingUnit: 'quantity_pcs',
      unitPrice: '',
      stockQuantity: '0',
      supplier: '',
      specifications: {},
    });
    setEditingMaterial(null);
  };

  const handleEdit = (material: Material) => {
    setEditingMaterial(material);
    setFormData({
      code: material.code,
      name: material.name,
      categoryId: material.categoryId,
      pricingUnit: material.pricingUnit,
      unitPrice: material.unitPrice.toString(),
      stockQuantity: material.stockQuantity.toString(),
      supplier: material.supplier || '',
      specifications: material.specifications || {},
    });
    setIsDialogOpen(true);
  };

  const handleSave = async () => {
    try {
      const payload = {
        code: formData.code,
        name: formData.name,
        categoryId: formData.categoryId,
        pricingUnit: formData.pricingUnit,
        unitPrice: parseFloat(formData.unitPrice),
        stockQuantity: parseFloat(formData.stockQuantity),
        supplier: formData.supplier || undefined,
        specifications: Object.keys(formData.specifications).length > 0 ? formData.specifications : undefined,
      };

      if (editingMaterial) {
        await apiClient.post('/materials/update', { id: editingMaterial.id, ...payload });
      } else {
        await apiClient.post('/materials/create', payload);
      }

      setIsDialogOpen(false);
      resetForm();
      fetchMaterials();
    } catch (error: any) {
      alert(error.response?.data?.error?.message || '保存失败');
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await apiClient.post('/materials/delete', { id: deleteId });
      setDeleteId(null);
      fetchMaterials();
    } catch (error: any) {
      alert(error.response?.data?.error?.message || '删除失败');
    }
  };

  const getCategoryName = (categoryId: string) => {
    const findCategory = (cats: MaterialCategory[]): string => {
      for (const cat of cats) {
        if (cat.id === categoryId) return cat.name;
        if (cat.children) {
          const found = findCategory(cat.children);
          if (found) return found;
        }
      }
      return '-';
    };
    return findCategory(categories);
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* 页面标题 */}
        <FadeIn>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">材料管理</h1>
              <p className="text-muted-foreground mt-1">
                管理生产所需的各种材料
              </p>
            </div>
            {isAdmin() && (
              <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogTrigger asChild>
                  <Button onClick={resetForm}>
                    <Plus className="w-4 h-4 mr-2" />
                    新增材料
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-lg">
                  <DialogHeader>
                    <DialogTitle>
                      {editingMaterial ? '编辑材料' : '新增材料'}
                    </DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 pt-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="grid gap-2">
                        <Label>材料编号</Label>
                        <Input
                          value={formData.code}
                          onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                          placeholder="如: PAPER-001"
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>材料名称</Label>
                        <Input
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          placeholder="如: 157g铜版纸"
                        />
                      </div>
                    </div>
                    
                    <div className="grid gap-2">
                      <Label>所属分类</Label>
                      <Select
                        value={formData.categoryId}
                        onValueChange={(value) => setFormData({ ...formData, categoryId: value })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="选择分类" />
                        </SelectTrigger>
                        <SelectContent>
                          {categories.map((cat) => (
                            <SelectItem key={cat.id} value={cat.id}>
                              {cat.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="grid gap-2">
                        <Label>计价单位</Label>
                        <Select
                          value={formData.pricingUnit}
                          onValueChange={(value) => setFormData({ ...formData, pricingUnit: value as PricingUnit })}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {pricingUnits.map((unit) => (
                              <SelectItem key={unit.value} value={unit.value}>
                                {unit.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-2">
                        <Label>单价（元）</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          value={formData.unitPrice}
                          onChange={(e) => setFormData({ ...formData, unitPrice: e.target.value })}
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="grid gap-2">
                        <Label>库存数量</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          value={formData.stockQuantity}
                          onChange={(e) => setFormData({ ...formData, stockQuantity: e.target.value })}
                          placeholder="0"
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>供应商</Label>
                        <Input
                          value={formData.supplier}
                          onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                          placeholder="供应商名称"
                        />
                      </div>
                    </div>
                    
                    <div className="flex justify-end gap-2 pt-4">
                      <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                        取消
                      </Button>
                      <Button onClick={handleSave}>
                        保存
                      </Button>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            )}
          </div>
        </FadeIn>

        {/* 搜索 */}
        <FadeIn delay={0.1}>
          <Card>
            <CardContent className="p-4">
              <div className="flex gap-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="搜索材料编号或名称..."
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    className="pl-9"
                  />
                </div>
                <Button variant="secondary" onClick={handleSearch}>
                  搜索
                </Button>
              </div>
            </CardContent>
          </Card>
        </FadeIn>

        {/* 材料列表 */}
        <FadeIn delay={0.2}>
          <Card>
            <CardHeader className="pb-0">
              <CardTitle className="text-lg font-medium">
                材料列表 <span className="text-muted-foreground text-sm">(共 {materials.length} 条)</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>编号</TableHead>
                      <TableHead>名称</TableHead>
                      <TableHead>分类</TableHead>
                      <TableHead>计价单位</TableHead>
                      <TableHead>单价</TableHead>
                      <TableHead>库存</TableHead>
                      <TableHead>供应商</TableHead>
                      {isAdmin() && <TableHead className="text-right">操作</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={isAdmin() ? 8 : 7} className="text-center py-8">
                          加载中...
                        </TableCell>
                      </TableRow>
                    ) : materials.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={isAdmin() ? 8 : 7} className="text-center py-8 text-muted-foreground">
                          <Package className="w-12 h-12 mx-auto mb-3 text-muted-foreground/50" />
                          暂无材料数据
                        </TableCell>
                      </TableRow>
                    ) : (
                      materials.map((material) => (
                        <TableRow key={material.id}>
                          <TableCell className="font-medium">{material.code}</TableCell>
                          <TableCell>{material.name}</TableCell>
                          <TableCell>{getCategoryName(material.categoryId)}</TableCell>
                          <TableCell>
                            {PRICING_UNIT_LABELS[material.pricingUnit]}
                          </TableCell>
                          <TableCell>¥{Number(material.unitPrice).toFixed(2)}</TableCell>
                          <TableCell>
                            <Badge variant={material.stockQuantity < 10 ? "destructive" : "secondary"}>
                              {material.stockQuantity}
                            </Badge>
                          </TableCell>
                          <TableCell>{material.supplier || '-'}</TableCell>
                          {isAdmin() && (
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-2">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleEdit(material)}
                                >
                                  <Edit className="w-4 h-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="text-destructive"
                                  onClick={() => setDeleteId(material.id)}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </TableCell>
                          )}
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </FadeIn>

        {/* 删除确认 */}
        <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>确认删除</AlertDialogTitle>
              <AlertDialogDescription>
                删除后无法恢复，确定要删除这个材料吗？
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>取消</AlertDialogCancel>
              <AlertDialogAction onClick={handleDelete} className="bg-destructive">
                删除
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </PageTransition>
  );
}
