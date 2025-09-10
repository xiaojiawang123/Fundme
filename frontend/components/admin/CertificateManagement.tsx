import { useState, useEffect, useRef } from 'react'
import { Plus, Edit, Trash2, Eye, CheckCircle, XCircle, Upload, X } from 'lucide-react'
import { Certificate, CertificateCondition } from '@/types/certificate'
import { createCertificate, getAllCertificates, updateCertificateStatus, checkIsAdmin } from '@/lib/contract'
import { useAuth } from '@/contexts/AuthContext'

interface CertificateManagementProps {
  onRefresh?: () => void
}

export default function CertificateManagement({ onRefresh }: CertificateManagementProps) {
  const { user } = useAuth()
  const [certificates, setCertificates] = useState<Certificate[]>([])
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [editingCertificate, setEditingCertificate] = useState<Certificate | null>(null)
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    icon: '',
    rarity: 'common' as 'common' | 'rare' | 'epic' | 'legendary',
    conditionTypes: ['projects_created'] as string[],
    targets: [1] as number[], // 确保是 number[] 类型
    descriptions: ['']
  })
  
  // 新增状态
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [previewImage, setPreviewImage] = useState<string>('')
  const [isCreating, setIsCreating] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const rarityOptions = [
    { value: 'common', label: '普通', color: 'bg-gray-100 text-gray-800' },
    { value: 'rare', label: '稀有', color: 'bg-blue-100 text-blue-800' },
    { value: 'epic', label: '史诗', color: 'bg-purple-100 text-purple-800' },
    { value: 'legendary', label: '传说', color: 'bg-yellow-100 text-yellow-800' }
  ]

  const conditionTypes = [
    { value: 'projects_created', label: '创建项目数量' },
    { value: 'donations_made', label: '捐赠次数' },
    { value: 'donation_amount', label: '捐赠总金额' },
    { value: 'projects_supported', label: '支持项目数量' }
  ]

  useEffect(() => {
    if (user?.walletAddress) {
      fetchCertificates()
    }
  }, [user?.walletAddress])

  // 从智能合约获取证书列表
  const fetchCertificates = async () => {
    try {
      console.log('开始获取证书列表...')
      
      // 检查合约连接
      if (!user?.walletAddress) {
        console.log('用户未连接钱包')
        return
      }
      
      const data = await getAllCertificates()
      console.log('获取到的证书数据:', data)
      setCertificates(data)
    } catch (error: any) {
      console.error('获取证书列表失败:', error)
      // 如果是合约错误，显示更友好的提示
      if (error.message?.includes('execution reverted')) {
        console.log('合约调用失败，可能是合约未部署或地址错误')
        setCertificates([]) // 设置为空数组而不是保持旧数据
      }
    }
  }

  // 新增：处理文件上传
  const handleFileUpload = async (file: File) => {
    if (!file) return

    // 验证文件类型
    if (!file.type.startsWith('image/')) {
      alert('请选择图片文件')
      return
    }

    // 验证文件大小 (最大 10MB)
    if (file.size > 10 * 1024 * 1024) {
      alert('文件太大，最大支持 10MB')
      return
    }

    setIsUploading(true)
    setUploadProgress(0)

    try {
      // 创建预览
      const reader = new FileReader()
      reader.onload = (e) => {
        setPreviewImage(e.target?.result as string)
      }
      reader.readAsDataURL(file)

      // 模拟上传进度
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval)
            return 90
          }
          return prev + 10
        })
      }, 100)

      // 上传到 Pinata
      const formData = new FormData()
      formData.append('file', file)

      const response = await fetch('/api/upload-to-pinata', {
        method: 'POST',
        body: formData
      })

      if (!response.ok) {
        throw new Error('上传失败')
      }

      const result = await response.json()
      
      // 设置上传进度为100%
      setUploadProgress(100)
      
      // 更新表单数据中的图标URL
      setFormData(prev => ({
        ...prev,
        icon: result.url
      }))

      // 延迟重置上传状态
      setTimeout(() => {
        setIsUploading(false)
        setUploadProgress(0)
      }, 1000)

    } catch (error) {
      console.error('上传失败:', error)
      alert('上传失败，请重试')
      setIsUploading(false)
      setUploadProgress(0)
      setPreviewImage('')
    }
  }

  // 新增：处理文件选择
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      handleFileUpload(file)
    }
  }

  // 新增：清除图标
  const clearIcon = () => {
    setFormData(prev => ({ ...prev, icon: '' }))
    setPreviewImage('')
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!user?.walletAddress) {
      alert('请先连接钱包')
      return
    }

    try {
      // 验证数组长度匹配（合约要求）
      if (formData.conditionTypes.length !== formData.targets.length || 
          formData.conditionTypes.length !== formData.descriptions.length) {
        alert('条件类型、目标值和描述的数量必须一致')
        return
      }

      // 验证必填字段（合约要求）
      if (!formData.title.trim() || !formData.rarity.trim()) {
        alert('标题和稀有度不能为空')
        return
      }

      setIsCreating(true)

      // 调用智能合约方法
      const result = await createCertificate(
        formData.title,
        formData.description,
        formData.icon,
        formData.rarity,
        formData.conditionTypes,
        formData.targets,
        formData.descriptions
      )

      if (result.success) {
        alert('证书创建成功！')
        setIsCreateModalOpen(false)
        setEditingCertificate(null)
        resetForm()
        setPreviewImage('')
        fetchCertificates()
        onRefresh?.()
      } else {
        alert(`创建失败: ${result.error}`)
      }

    } catch (error: any) {
      console.error('创建证书失败:', error)
      alert(`创建证书失败: ${error.message}`)
    } finally {
      setIsCreating(false)
    }
  }

  const handleEdit = (certificate: Certificate) => {
    setEditingCertificate(certificate)
    const conditionTypes = certificate.conditions.map(c => c.type)
    const targets = certificate.conditions.map(c => c.target) // target 已经是 number 类型
    const descriptions = certificate.conditions.map(c => c.description)
    
    setFormData({
      title: certificate.title,
      description: certificate.description,
      icon: certificate.icon,
      rarity: certificate.rarity,
      conditionTypes,
      targets,
      descriptions
    })
    
    if (certificate.icon) {
      setPreviewImage(certificate.icon)
    }
    
    setIsEditModalOpen(true)
  }

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这个证书吗？此操作不可撤销。')) return
    
    try {
      // 这里可以调用合约的删除方法（如果有的话）
      // 或者只是从本地状态中移除
      setCertificates(prev => prev.filter(cert => cert._id !== id))
      onRefresh?.()
    } catch (error) {
      console.error('删除证书失败:', error)
    }
  }

  const resetForm = () => {
    setFormData({
      title: '',
      description: '',
      icon: '',
      rarity: 'common' as 'common' | 'rare' | 'epic' | 'legendary',
      conditionTypes: ['projects_created'],
      targets: [1], // 确保是 number 类型
      descriptions: ['']
    })
    setPreviewImage('')
  }

  const addCondition = () => {
    setFormData(prev => ({
      ...prev,
      conditionTypes: [...prev.conditionTypes, 'projects_created'],
      targets: [...prev.targets, 1],
      descriptions: [...prev.descriptions, '']
    }))
  }

  const removeCondition = (index: number) => {
    setFormData(prev => ({
      ...prev,
      conditionTypes: prev.conditionTypes.filter((_, i) => i !== index),
      targets: prev.targets.filter((_, i) => i !== index),
      descriptions: prev.descriptions.filter((_, i) => i !== index)
    }))
  }

  const updateCondition = (index: number, field: 'type' | 'target' | 'description', value: any) => {
    setFormData(prev => {
      const newFormData = { ...prev }
      
      if (field === 'type') {
        newFormData.conditionTypes[index] = value
      } else if (field === 'target') {
        newFormData.targets[index] = parseInt(value) || 1 // 确保转换为 number
      } else if (field === 'description') {
        newFormData.descriptions[index] = value
      }
      
      return newFormData
    })
  }

  const getRarityLabel = (rarity: string) => {
    return rarityOptions.find(option => option.value === rarity)?.label || '未知'
  }

  const getRarityColor = (rarity: string) => {
    return rarityOptions.find(option => option.value === rarity)?.color || 'bg-gray-100 text-gray-800'
  }

  return (
    <div className="bg-white rounded-lg shadow-sm">
      <div className="px-6 py-4 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-medium text-gray-900">数字证书管理</h3>
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors flex items-center space-x-2 shadow-sm hover:shadow-md transform hover:scale-105"
          >
            <Plus className="h-4 w-4" />
            <span>创建证书</span>
          </button>
        </div>
      </div>

      {/* 钱包连接提示 */}
      {!user?.walletAddress && (
        <div className="p-6 text-center">
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <p className="text-yellow-800">请先连接钱包以管理证书</p>
          </div>
        </div>
      )}

      {/* 证书列表 */}
      {user?.walletAddress && (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gradient-to-r from-blue-50 to-indigo-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  证书信息
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  稀有度
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  条件数量
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  状态
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  操作
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {certificates.map((certificate) => (
                <tr key={certificate._id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center space-x-3">
                      <div className="flex-shrink-0">
                        <div className="w-12 h-12 bg-gradient-to-br from-blue-100 to-indigo-100 rounded-full flex items-center justify-center shadow-sm">
                          {certificate.icon ? (
                            <img src={certificate.icon} alt="" className="w-10 h-10 rounded-full object-cover" />
                          ) : (
                            <span className="text-blue-500 text-sm font-medium">图标</span>
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="text-sm font-medium text-gray-900">{certificate.title}</div>
                        <div className="text-sm text-gray-500">{certificate.description}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex px-3 py-1 text-xs font-semibold rounded-full ${getRarityColor(certificate.rarity)} shadow-sm`}>
                      {getRarityLabel(certificate.rarity)}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded-full text-xs font-medium">
                      {certificate.conditions.length} 个
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {certificate.isActive ? (
                      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800 shadow-sm">
                        <CheckCircle className="w-3 h-3 mr-1" />
                        激活
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800 shadow-sm">
                        <XCircle className="w-3 h-3 mr-1" />
                        停用
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => handleEdit(certificate)}
                        className="text-blue-600 hover:text-blue-900 p-1 rounded-full hover:bg-blue-50 transition-colors"
                        title="编辑"
                      >
                        <Edit className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(certificate._id)}
                        className="text-red-600 hover:text-red-900 p-1 rounded-full hover:bg-red-50 transition-colors"
                        title="删除"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 创建/编辑证书模态框 */}
      {(isCreateModalOpen || isEditModalOpen) && (
        <div className="fixed inset-0 bg-black bg-opacity-50 overflow-y-auto h-full w-full z-50 flex items-start justify-center p-4 pt-8">
          <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden">
            {/* 弹窗头部 */}
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-8 py-6 text-white">
              <div className="flex items-center justify-between">
                <h3 className="text-2xl font-bold">
                  {editingCertificate ? '编辑证书' : '创建新证书'}
                </h3>
                <button
                  onClick={() => {
                    setIsCreateModalOpen(false)
                    setIsEditModalOpen(false)
                    setEditingCertificate(null)
                    resetForm()
                  }}
                  className="text-white hover:text-gray-200 transition-colors p-2 rounded-full hover:bg-white hover:bg-opacity-20"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>
              <p className="text-blue-100 mt-2">
                {editingCertificate ? '修改现有证书的信息和条件' : '创建新的数字证书，设置获得条件和稀有度'}
              </p>
            </div>

            {/* 弹窗内容 - 移除固定高度限制 */}
            <div className="p-8">
              <form onSubmit={handleSubmit} className="space-y-8">
                {/* 基本信息区域 */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-3">
                        证书标题 <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={formData.title}
                        onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                        className="w-full px-4 py-4 border-2 border-gray-200 rounded-xl shadow-sm focus:ring-4 focus:ring-blue-100 focus:border-blue-500 transition-all duration-200 text-lg"
                        required
                        placeholder="例如：项目创建者"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-3">描述</label>
                      <textarea
                        value={formData.description}
                        onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                        rows={4}
                        className="w-full px-4 py-4 border-2 border-gray-200 rounded-xl shadow-sm focus:ring-4 focus:ring-blue-100 focus:border-blue-500 transition-all duration-200 resize-none"
                        placeholder="详细描述这个证书的含义和获得方式..."
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-3">稀有度 <span className="text-red-500">*</span></label>
                      <select
                        value={formData.rarity}
                        onChange={(e) => setFormData(prev => ({ ...prev, rarity: e.target.value as any }))}
                        className="w-full px-4 py-4 border-2 border-gray-200 rounded-xl shadow-sm focus:ring-4 focus:ring-blue-100 focus:border-blue-500 transition-all duration-200 text-lg"
                        required
                      >
                        {rarityOptions.map(option => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* 图标上传区域 */}
                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-3">证书图标</label>
                      
                      <div className="space-y-4">
                        {/* 预览区域 */}
                        {(previewImage || formData.icon) && (
                          <div className="relative inline-block">
                            <img 
                              src={previewImage || formData.icon} 
                              alt="预览" 
                              className="w-32 h-32 rounded-2xl object-cover border-4 border-gray-200 shadow-lg"
                            />
                            <button
                              type="button"
                              onClick={clearIcon}
                              className="absolute -top-3 -right-3 bg-red-500 text-white rounded-full p-2 hover:bg-red-600 transition-colors shadow-lg hover:scale-110"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                        
                        {/* 上传按钮 */}
                        <div className="space-y-3">
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleFileSelect}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isUploading}
                            className="w-full px-6 py-4 bg-gradient-to-r from-blue-500 to-indigo-500 text-white rounded-xl hover:from-blue-600 hover:to-indigo-600 disabled:from-gray-400 disabled:to-gray-500 disabled:cursor-not-allowed transition-all duration-200 flex items-center justify-center space-x-3 shadow-lg hover:shadow-xl transform hover:scale-105"
                          >
                            <Upload className="h-5 w-5" />
                            <span className="font-medium">
                              {isUploading ? '上传中...' : '选择图片'}
                            </span>
                          </button>
                          
                          {isUploading && (
                            <div className="space-y-2">
                              <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                                <div 
                                  className="bg-gradient-to-r from-blue-500 to-indigo-500 h-3 rounded-full transition-all duration-300"
                                  style={{ width: `${uploadProgress}%` }}
                                ></div>
                              </div>
                              <div className="flex justify-between text-sm text-gray-600">
                                <span>上传进度</span>
                                <span>{uploadProgress}%</span>
                              </div>
                            </div>
                          )}
                        </div>
                        
                        <div className="text-sm text-gray-500 bg-gray-50 p-3 rounded-lg">
                          <p className="font-medium mb-1">📋 上传要求：</p>
                          <ul className="space-y-1 text-xs">
                            <li>• 支持 JPG、PNG、GIF 格式</li>
                            <li>• 最大文件大小：10MB</li>
                            <li>• 图片将上传到 IPFS 网络</li>
                            <li>• 建议尺寸：512x512 像素</li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 分割线 */}
                <div className="border-t-2 border-gray-100 my-8"></div>

                {/* 获得条件区域 */}
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h4 className="text-lg font-semibold text-gray-800">获得条件</h4>
                      <p className="text-sm text-gray-600">设置用户获得此证书需要满足的条件</p>
                    </div>
                    <button
                      type="button"
                      onClick={addCondition}
                      className="px-6 py-3 bg-green-500 text-white rounded-xl hover:bg-green-600 transition-colors flex items-center space-x-3 shadow-lg hover:shadow-xl transform hover:scale-105"
                    >
                      <Plus className="h-5 w-5" />
                      <span className="font-medium">添加条件</span>
                    </button>
                  </div>
                  
                  <div className="space-y-4">
                    {formData.conditionTypes.map((conditionType, index) => (
                      <div key={index} className="flex items-center space-x-4 p-6 border-2 border-gray-100 rounded-xl bg-gradient-to-r from-gray-50 to-white shadow-sm hover:shadow-md transition-all duration-200">
                        <div className="flex-shrink-0">
                          <span className="inline-flex items-center justify-center w-8 h-8 bg-blue-100 text-blue-600 rounded-full text-sm font-medium">
                            {index + 1}
                          </span>
                        </div>
                        
                        <select
                          value={conditionType}
                          onChange={(e) => updateCondition(index, 'type', e.target.value)}
                          className="px-4 py-3 border-2 border-gray-200 rounded-lg text-sm focus:ring-4 focus:ring-blue-100 focus:border-blue-500 transition-all duration-200 min-w-[180px]"
                        >
                          {conditionTypes.map(type => (
                            <option key={type.value} value={type.value}>
                              {type.label}
                            </option>
                          ))}
                        </select>
                        
                        <input
                          type="number"
                          value={formData.targets[index]}
                          onChange={(e) => updateCondition(index, 'target', e.target.value)}
                          placeholder="目标值"
                          className="px-4 py-3 border-2 border-gray-200 rounded-lg text-sm focus:ring-4 focus:ring-blue-100 focus:border-blue-500 transition-all duration-200 w-32"
                          min="1"
                          required
                        />
                        
                        <input
                          type="text"
                          value={formData.descriptions[index]}
                          onChange={(e) => updateCondition(index, 'description', e.target.value)}
                          placeholder="条件描述"
                          className="flex-1 px-4 py-3 border-2 border-gray-200 rounded-lg text-sm focus:ring-4 focus:ring-blue-100 focus:border-blue-500 transition-all duration-200"
                          required
                        />
                        
                        {formData.conditionTypes.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeCondition(index)}
                            className="px-4 py-3 bg-red-500 text-white text-sm rounded-lg hover:bg-red-600 transition-colors flex items-center space-x-2 shadow-sm hover:shadow-lg"
                          >
                            <XCircle className="h-4 w-4" />
                            <span>删除</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 操作按钮 */}
                <div className="flex items-center justify-end space-x-4 pt-8 border-t-2 border-gray-100">
                  <button
                    type="button"
                    onClick={() => {
                      setIsCreateModalOpen(false)
                      setIsEditModalOpen(false)
                      setEditingCertificate(null)
                      resetForm()
                    }}
                    className="px-8 py-4 border-2 border-gray-300 rounded-xl text-gray-700 hover:bg-gray-50 hover:border-gray-400 transition-all duration-200 font-medium shadow-sm hover:shadow-md"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={isCreating}
                    className="px-8 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all duration-200 font-medium shadow-lg hover:shadow-xl transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isCreating ? '创建中...' : (editingCertificate ? '更新证书' : '创建证书')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
