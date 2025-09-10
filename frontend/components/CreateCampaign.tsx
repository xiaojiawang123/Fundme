'use client'

import { useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { createCampaign } from '@/lib/contract'
import { api } from '@/lib/api'
import { Upload, DollarSign, Calendar, FileText, Sparkles, Image, Loader2, Wallet } from 'lucide-react'
import toast from 'react-hot-toast'
import './CreateCampaign.css'

export default function CreateCampaign() {
  const { user, connectWallet, checkWalletConnection } = useAuth()
  const [isLoading, setIsLoading] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState('')
  const [selectedImage, setSelectedImage] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string>('')
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    targetAmount: '',
    endDate: '',
    nftFrameworkCID: ''
  })

  // 计算结束日期（默认30天后）
  const getDefaultEndDate = () => {
    const date = new Date()
    date.setDate(date.getDate() + 30)
    return date.toISOString().split('T')[0]
  }

  // 计算天数差
  const calculateDaysDifference = (endDate: string) => {
    const start = new Date()
    const end = new Date(endDate)
    
    // 直接计算毫秒差，然后转换为天数
    const diffTime = end.getTime() - start.getTime()
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24)) // 向下取整，确保不超时
    
    console.log('=== 创建项目时的天数计算 ===')
    console.log('开始时间 (start):', start.toLocaleString('zh-CN'))
    console.log('结束时间 (end):', end.toLocaleString('zh-CN'))
    console.log('时间差 (毫秒):', diffTime)
    console.log('计算出的天数 (diffDays):', diffDays)
    console.log('============================')
    
    return diffDays > 0 ? diffDays : 1
  }

  // 处理图片选择
  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      if (!file.type.startsWith('image/')) {
        toast.error('请选择图片文件')
        return
      }
      
      if (file.size > 10 * 1024 * 1024) {
        toast.error('图片大小不能超过 10MB')
        return
      }

      setSelectedImage(file)
      
      const reader = new FileReader()
      reader.onload = (e) => {
        setImagePreview(e.target?.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  // 上传图片到 Pinata
  const uploadToPinata = async (file: File): Promise<string> => {
    setIsUploading(true)
    setUploadProgress('正在上传图片...')

    try {
      const formData = new FormData()
      formData.append('file', file)

      const response = await fetch('/api/upload-to-pinata', {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || '上传失败')
      }

      const result = await response.json()
      setUploadProgress('上传成功！')
      
      return result.cid
    } catch (error) {
      console.error('上传失败:', error)
      throw new Error('图片上传失败，请重试')
    } finally {
      setIsUploading(false)
      setUploadProgress('')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)

    try {
      // 检查用户是否已连接钱包
      if (!user?.walletAddress) {
        toast.error('请先连接钱包')
        const walletAddress = await connectWallet()
        if (!walletAddress) {
          return
        }
      }

      // 检查当前连接的钱包地址是否与用户绑定的地址一致
      const isWalletConnected = await checkWalletConnection()
      if (!isWalletConnected) {
        toast.error('请使用绑定的钱包地址进行创建')
        return
      }

      let nftFrameworkCID = formData.nftFrameworkCID

      // 如果有选择图片，先上传到 Pinata
      if (selectedImage) {
        setUploadProgress('正在上传 NFT 模板图片...')
        nftFrameworkCID = await uploadToPinata(selectedImage)
        setFormData(prev => ({ ...prev, nftFrameworkCID }))
      }

      // 如果没有 CID，提示用户
      if (!nftFrameworkCID) {
        toast.error('请上传 NFT 模板图片')
        return
      }

      // 计算活动天数
      const durationInDays = calculateDaysDifference(formData.endDate)

      // 在调用合约前添加调试信息
      console.log('=== 调用合约创建项目 ===')
      console.log('描述:', formData.description)
      console.log('目标金额:', formData.targetAmount)
      console.log('计算出的天数:', durationInDays)
      console.log('NFT CID:', nftFrameworkCID)
      console.log('当前时间戳:', Math.floor(Date.now() / 1000))
      console.log('预期截止时间戳:', Math.floor(Date.now() / 1000) + (durationInDays * 24 * 60 * 60))
      console.log('预期截止时间:', new Date((Math.floor(Date.now() / 1000) + (durationInDays * 24 * 60 * 60)) * 1000).toLocaleString('zh-CN'))
      console.log('=======================')

      // 第一步：在区块链上创建活动
      setUploadProgress('正在区块链上创建活动...')
      const result = await createCampaign(
        formData.description,
        formData.targetAmount,
        durationInDays,
        nftFrameworkCID
      )

      if (!result.success) {
        console.error('区块链创建失败:', result.error)
        toast.error(`区块链创建失败: ${result.error}`)
        return
      }

      console.log('区块链创建成功:', result)
      console.log('campaignId:', result.campaignId)

      // 第二步：在 MongoDB 中存储活动信息
      setUploadProgress('正在保存到数据库...')
      try {
        const mongoData = {
          title: formData.title,
          description: formData.description,
          targetAmount: parseFloat(formData.targetAmount),
          category: 'blockchain',
          imageUrl: nftFrameworkCID ? `https://gateway.pinata.cloud/ipfs/${nftFrameworkCID}` : '',
          deadline: new Date(formData.endDate).toISOString(),
          creator: user?.id, // 确保传递用户ID
          blockchainData: {
            campaignId: result.campaignId,
            nftFrameworkCID: nftFrameworkCID,
            durationInDays: durationInDays,
            creatorWalletAddress: user?.walletAddress // 保存创建者的钱包地址
          }
        }

        console.log('准备保存到数据库:', mongoData)
        const response = await api.post('/projects', mongoData)
        
        if (response.status === 201) {
          toast.success('募捐活动创建成功！已同时保存到区块链和数据库。项目正在等待管理员审批，审批通过后将在项目列表中显示。')
          // 重置表单
          setFormData({
            title: '',
            description: '',
            targetAmount: '',
            endDate: getDefaultEndDate(),
            nftFrameworkCID: ''
          })
          setSelectedImage(null)
          setImagePreview('')
        } else {
          toast.error('区块链活动创建成功，但数据库保存失败。请检查网络连接。')
        }
      } catch (dbError: any) {
        console.error('数据库保存失败:', dbError)
        toast.error('区块链活动创建成功，但数据库保存失败。活动仍然有效。')
      }
    } catch (error: any) {
      toast.error(error.message || '创建失败，请检查网络连接和钱包状态')
    } finally {
      setIsLoading(false)
      setUploadProgress('')
    }
  }

  const handleInputChange = (field: string, value: string | number) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  // 格式化日期显示
  const formatDate = (dateString: string) => {
    if (!dateString) return ''
    const date = new Date(dateString)
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  return (
    <div className="create-campaign-container">
      <div className="create-campaign-content">
        <div className="create-campaign-card">
          {/* Header */}
          <div className="create-campaign-header">
            <div className="create-campaign-header-content">
              <div className="create-campaign-icon">
                <Sparkles className="h-8 w-8 text-white" />
              </div>
              <div>
                <h1 className="create-campaign-title">创建募捐活动</h1>
                <p className="create-campaign-subtitle">发起一个透明的区块链募捐活动</p>
              </div>
            </div>
          </div>

          {/* 钱包连接状态 */}
          <div className="wallet-status-section">
            {user?.walletAddress ? (
              <div className="wallet-connected">
                <Wallet className="h-4 w-4 text-green-500" />
                <span>钱包已连接: {user.walletAddress.slice(0, 6)}...{user.walletAddress.slice(-4)}</span>
              </div>
            ) : (
              <div className="wallet-not-connected">
                <Wallet className="h-4 w-4 text-red-500" />
                <span>请先连接钱包</span>
                <button 
                  onClick={connectWallet}
                  className="connect-wallet-btn"
                >
                  连接钱包
                </button>
              </div>
            )}
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="create-campaign-form">
            {/* 活动标题 */}
            <div className="form-group">
              <label className="form-label">
                <FileText className="h-4 w-4" />
                <span>活动标题</span>
              </label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => handleInputChange('title', e.target.value)}
                placeholder="为您的募捐活动起一个吸引人的标题"
                className="form-input"
                required
              />
            </div>

            {/* 活动描述 */}
            <div className="form-group">
              <label className="form-label">
                <FileText className="h-4 w-4" />
                <span>活动描述</span>
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => handleInputChange('description', e.target.value)}
                placeholder="详细描述您的募捐活动目的、背景和资金用途..."
                className="form-input form-textarea"
                required
              />
            </div>

            {/* 金额和结束日期 */}
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">
                  <DollarSign className="h-4 w-4" />
                  <span>目标金额 (KNS)</span>
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  value={formData.targetAmount}
                  onChange={(e) => handleInputChange('targetAmount', e.target.value)}
                  placeholder="例如：1 或 0.5 或 10.25"
                  className="form-input"
                  required
                />
                <p className="text-sm text-gray-500 mt-1">
                  支持任意金额，最小 0.001 KNS
                </p>
              </div>

              <div className="form-group">
                <label className="form-label">
                  <Calendar className="h-4 w-4" />
                  <span>活动结束日期</span>
                </label>
                <input
                  type="date"
                  min={new Date().toISOString().split('T')[0]}
                  value={formData.endDate}
                  onChange={(e) => handleInputChange('endDate', e.target.value)}
                  className="form-input date-input"
                  required
                />
                {formData.endDate && (
                  <p className="text-sm text-gray-500 mt-1">
                    活动将持续 {calculateDaysDifference(formData.endDate)} 天
                    ({formatDate(formData.endDate)} 结束)
                  </p>
                )}
              </div>
            </div>

            {/* NFT 模板图片上传 */}
            <div className="form-group">
              <label className="form-label">
                <Image className="h-4 w-4" />
                <span>NFT 模板图片</span>
              </label>
              
              <div className="upload-area">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageSelect}
                  className="hidden"
                  id="imageUpload"
                  disabled={isUploading}
                />
                <label htmlFor="imageUpload" className="cursor-pointer">
                  {imagePreview ? (
                    <div className="image-preview">
                      <img src={imagePreview} alt="预览" />
                      <div className="image-preview-overlay">
                        <div className="text-white text-center">
                          <Upload className="h-6 w-6 mx-auto mb-2" />
                          <span>点击更换图片</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <Image className="upload-icon h-12 w-12 mx-auto" />
                      <div className="upload-text">点击上传图片</div>
                      <div className="upload-hint">支持 JPG, PNG, GIF (最大 10MB)</div>
                    </div>
                  )}
                </label>
              </div>

              {/* 上传进度 */}
              {isUploading && (
                <div className="upload-progress">
                  <Loader2 className="h-4 w-4" />
                  <span>{uploadProgress}</span>
                </div>
              )}

              <p className="upload-hint mt-2">
                上传 NFT 模板图片到 IPFS，捐赠者将获得基于此模板的 NFT。图片将自动上传到 Pinata 并获取 CID。
              </p>
            </div>

            {/* 提交按钮 */}
            <button
              type="submit"
              disabled={isLoading || isUploading || !user?.walletAddress}
              className="submit-button"
            >
              {isLoading ? (
                <>
                  <div className="loading-spinner"></div>
                  <span>创建中...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5" />
                  <span>创建募捐活动</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
