import { useState, useEffect } from 'react'
import { CheckCircle, Award, Star, Crown, Zap, Sparkles } from 'lucide-react'
import { getAllCertificates, checkCertificateEligibility, userHasCertificate, mintCertificate } from '@/lib/contract'
import { useAuth } from '@/contexts/AuthContext'
import './Achievements.css'
import { ethers } from 'ethers'

interface Certificate {
  id: number
  title: string
  description: string
  icon: string
  rarity: string
  isActive: boolean
  createdAt: number
  conditions: {
    type: string
    target: number
    description: string
  }[]
}

export default function Achievements() {
  const [certificates, setCertificates] = useState<Certificate[]>([])
  const [loading, setLoading] = useState(true)
  const { user } = useAuth()

  useEffect(() => {
    fetchCertificates()
  }, [])

  const fetchCertificates = async () => {
    try {
      if (user?.walletAddress) {
        const data = await getAllCertificates()
        
        // 转换数据结构以匹配 Certificate 接口
        const transformedData: Certificate[] = data.map((cert: any) => ({
          id: cert._id || cert.id,
          title: cert.title,
          description: cert.description,
          icon: cert.icon,
          rarity: cert.rarity,
          isActive: cert.isActive,
          createdAt: typeof cert.createdAt === 'string' ? new Date(cert.createdAt).getTime() : cert.createdAt,
          conditions: cert.conditions || []
        }))
        
        setCertificates(transformedData)
      }
    } catch (error) {
      console.error('获取证书列表失败:', error)
    } finally {
      setLoading(false)
    }
  }

  // 修改第98-112行的铸造逻辑
  const handleMintNFT = async (certificateId: number) => {
    try {
      // 检查是否已经拥有该证书
      const hasCertificate = await userHasCertificate(user?.walletAddress || '', certificateId.toString())
      if (hasCertificate) {
        alert('您已经拥有这个证书NFT了！')
        return
      }

      // 确认铸造操作
      if (!confirm(`确定要铸造 "${certificates.find(c => c.id === certificateId)?.title}" 证书NFT吗？\n\n注意：此操作需要支付少量gas费用。`)) {
        return
      }

      console.log('开始铸造NFT:', certificateId)
      
      // 调用合约的 mintCertificate 方法（现在包含动画效果）
      const result = await mintCertificate(certificateId.toString())
      
      if (result.success) {
        // 显示成功消息（动画已经在 mintCertificate 中显示）
        console.log('🎉 铸造成功！')
        console.log('交易哈希:', result.txHash)
        console.log('区块号:', result.blockNumber)
        console.log('Gas使用量:', result.gasUsed)
        
        // 刷新进度数据
        const newProgressInfo = await getProgressInfo(certificates.find(c => c.id === certificateId)!)
        setProgressData(prev => ({
          ...prev,
          [certificateId]: newProgressInfo
        }))
        
        // 可选：刷新整个证书列表
        fetchCertificates()
      } else {
        alert(`铸造失败: ${result.error}`)
      }
      
    } catch (error: any) {
      console.error('铸造NFT失败:', error)
      alert(`铸造失败: ${error.message}`)
    }
  }

  const getRarityInfo = (rarity: string) => {
    const rarityConfig = {
      common: { label: '普通', color: 'common', icon: Award },
      rare: { label: '稀有', color: 'rare', icon: Star },
      epic: { label: '史诗', color: 'epic', icon: Zap },
      legendary: { label: '传说', color: 'legendary', icon: Crown }
    }
    
    return rarityConfig[rarity.toLowerCase() as keyof typeof rarityConfig] || rarityConfig.common
  }

  // 根据合约方法获取真实进度
  const getProgressInfo = async (certificate: Certificate) => {
    if (!user?.walletAddress) {
      console.log('用户未连接钱包，返回默认进度')
      return {
        current: 0,
        target: 1, // 默认目标为1
        percentage: 0,
        isEarned: false,
        canClaim: false
      }
    }

    try {
      // 添加调试信息
      console.log(`=== 检查证书 ${certificate.id} 的进度 ===`)
      console.log('用户地址:', user.walletAddress)
      console.log('证书标题:', certificate.title)
      console.log('证书条件数量:', certificate.conditions.length)
      console.log('证书条件详情:', certificate.conditions)
      
      // 如果证书没有条件，使用默认值
      if (certificate.conditions.length === 0) {
        console.log('证书没有条件，使用默认进度')
        return {
          current: 0,
          target: 1,
          percentage: 0,
          isEarned: false,
          canClaim: false
        }
      }
      
      // 尝试调用合约方法
      console.log('正在调用 checkCertificateEligibility...')
      const { eligible, progress } = await checkCertificateEligibility(user.walletAddress, certificate.id.toString())
      console.log('checkCertificateEligibility 返回:', { eligible, progress })
      
      console.log('正在调用 userHasCertificate...')
      const hasCert = await userHasCertificate(user.walletAddress, certificate.id.toString())
      console.log('userHasCertificate 返回:', hasCert)
      
      // 安全地处理 BigInt 类型，并正确转换 Wei 到 KNS
      const totalConditions = certificate.conditions.length || 1

      // 处理当前进度 - 如果是金额类型，需要从 Wei 转换为 KNS
      const currentProgress = progress.reduce((sum: number, p: any, index: number) => {
        const condition = certificate.conditions[index]
        if (!condition) return sum
        
        // 如果是金额相关的条件，需要从 Wei 转换为 KNS
        if (condition.type === 'donation_amount' || condition.type === 'donation_amount_total') {
          // 安全地处理大数值，避免科学计数法
          let progressValue: string
          if (typeof p === 'bigint') {
            progressValue = p.toString()
          } else if (typeof p === 'number') {
            // 如果数字太大，使用 BigInt 来避免科学计数法
            if (p > Number.MAX_SAFE_INTEGER) {
              progressValue = BigInt(Math.floor(p)).toString()
            } else {
              progressValue = p.toString()
            }
          } else {
            progressValue = String(p || 0)
          }
          
          // 使用 ethers.formatEther 正确转换 Wei 到 KNS
          const knsValue = parseFloat(ethers.formatEther(progressValue))
          return sum + knsValue
        } else {
          // 其他类型（如计数）直接使用原值
          const progressValue = typeof p === 'bigint' ? Number(p) : Number(p) || 0
          return sum + progressValue
        }
      }, 0)

      // 处理目标进度 - 如果是金额类型，需要从 Wei 转换为 KNS
      const targetProgress = certificate.conditions.reduce((sum: number, c: { target: number | bigint; type: string }) => {
        // 如果是金额相关的条件，需要从 Wei 转换为 KNS
        if (c.type === 'donation_amount' || c.type === 'donation_amount_total') {
          // 安全地处理大数值，避免科学计数法
          let targetValue: string
          if (typeof c.target === 'bigint') {
            targetValue = c.target.toString()
          } else if (typeof c.target === 'number') {
            // 如果数字太大，使用 BigInt 来避免科学计数法
            if (c.target > Number.MAX_SAFE_INTEGER) {
              targetValue = BigInt(Math.floor(c.target)).toString()
            } else {
              targetValue = c.target.toString()
            }
          } else {
            targetValue = String(c.target || 0)
          }
          
          // 使用 ethers.formatEther 正确转换 Wei 到 KNS
          const knsValue = parseFloat(ethers.formatEther(targetValue))
          return sum + knsValue
        } else {
          // 其他类型（如计数）直接使用原值
          const targetValue = typeof c.target === 'bigint' ? Number(c.target) : Number(c.target) || 0
          return sum + targetValue
        }
      }, 0)
      
      console.log('进度计算:', {
        totalConditions,
        currentProgress,
        targetProgress,
        progressArray: progress
      })
      
      // 修改第228-234行
      const result = {
        current: currentProgress,
        target: targetProgress,
        percentage: targetProgress > 0 ? Math.round((currentProgress / targetProgress) * 100) : 0,
        isEarned: hasCert,
        canClaim: eligible && !hasCert && currentProgress >= targetProgress
      }
      
      console.log('=== 最终进度结果 ===')
      console.log('当前进度:', result.current)
      console.log('目标进度:', result.target)
      console.log('完成百分比:', result.percentage + '%')
      console.log('是否已获得:', result.isEarned)
      console.log('是否可以铸造:', result.canClaim)
      console.log('========================')
      
      return result
      
    } catch (error: any) {
      console.error('❌ 获取进度失败:', error)
      console.error('错误详情:', {
        certificateId: certificate.id,
        userAddress: user.walletAddress,
        error: error.message
      })
      
      // 返回默认值
      return {
        current: 0,
        target: certificate.conditions.length || 1,
        percentage: 0,
        isEarned: false,
        canClaim: false
      }
    }
  }

  // 使用 useEffect 来异步获取进度信息
  const [progressData, setProgressData] = useState<{[key: number]: any}>({})

  useEffect(() => {
    if (certificates.length > 0 && user?.walletAddress) {
      const fetchProgress = async () => {
        const progressMap: {[key: number]: any} = {}
        for (const cert of certificates) {
          progressMap[cert.id] = await getProgressInfo(cert)
        }
        setProgressData(progressMap)
      }
      fetchProgress()
    }
  }, [certificates, user])

  const earnedCount = Object.values(progressData).filter(p => p.isEarned).length
  const totalCount = certificates.length

  if (loading) {
    return (
      <div className="achievements-loading">
        <div className="loading-spinner"></div>
      </div>
    )
  }

  return (
    <div className="achievements-container">
      <div className="achievements-header">
        <h1 className="achievements-title">成就列表</h1>
        <p className="achievements-subtitle">
          已获得 {earnedCount}/{totalCount} 个成就
        </p>
      </div>

      <div className="achievements-grid">
        {certificates.map((certificate) => {
          const rarityInfo = getRarityInfo(certificate.rarity)
          const RarityIcon = rarityInfo.icon
          const progressInfo = progressData[certificate.id] || {
            current: 0,
            target: certificate.conditions.length || 1,
            percentage: 0,
            isEarned: false,
            canClaim: false
          }
          
          return (
            <div key={certificate.id} className={`achievement-card ${rarityInfo.color}`}>
              {/* 稀有度标签 */}
              <div className="rarity-badge">
                <RarityIcon className="rarity-icon" />
                <span>{rarityInfo.label}</span>
                </div>
                
                {/* 成就图标 */}
              <div className="achievement-icon">
                {certificate.icon ? (
                  <img src={certificate.icon} alt="" className="icon-image" />
                ) : (
                  <div className="icon-placeholder">
                    <Sparkles className="placeholder-icon" />
                    </div>
                  )}
              </div>

              {/* 成就信息 */}
              <div className="achievement-content">
                <h3 className="achievement-title">{certificate.title}</h3>
                <p className="achievement-description">{certificate.description}</p>

                {/* 状态显示 */}
                {progressInfo.isEarned ? (
                  <div className="achievement-earned">
                    <button className="earned-button" disabled>
                      <CheckCircle className="earned-icon" />
                      <span>已获得</span>
                    </button>
                  </div>
                ) : (
                  <div className="achievement-progress">
                    {/* 进度说明文字 - 只显示"进度"标题 */}
                    <div className="progress-title">
                      进度:
                    </div>
                    
                    {/* 进度条 */}
                    <div className="progress-bar">
                      <div 
                        className="progress-fill"
                        style={{ width: `${progressInfo.percentage}%` }}
                      ></div>
                    </div>
                    
                    {/* 进度文本 */}
                    <div className="progress-text">
                      {progressInfo.current}/{progressInfo.target}
                    </div>

                    {/* 铸造NFT按钮 - 一直显示，点击时检查条件 */}
                      <button
                      onClick={() => handleMintNFT(certificate.id)}
                      className="mint-button"
                      >
                      <Sparkles className="mint-icon" />
                        铸造NFT
                      </button>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

