import { ethers } from 'ethers'
import { FUNDME_PLATFORM_ABI, FUNDME_PLATFORM_ADDRESS } from './contracts/fundme-platform-abi'
import { FUNDME_TOKEN_ABI, FUNDME_TOKEN_ADDRESS } from './contracts/fundme-token-abi'
import { Certificate, CertificateCondition } from '@/types/certificate'

// 扩展 Window 接口以包含 ethereum
declare global {
  interface Window {
    ethereum?: any
  }
}

// Sepolia测试网配置
const SEPOLIA_CHAIN_ID = 11155111

// 检查是否在浏览器环境中且有 MetaMask
function checkEthereum() {
  if (typeof window === 'undefined') {
    throw new Error('This function must be called in a browser environment')
  }
  
  if (!window.ethereum) {
    throw new Error('MetaMask is not installed. Please install MetaMask to use this feature.')
  }
  
  return window.ethereum
}

// 获取合约实例
export function getContract(signer?: ethers.Signer) {
  const ethereum = checkEthereum()
  const provider = new ethers.BrowserProvider(ethereum)
  
  // 添加调试信息
  console.log('=== 合约配置调试信息 ===')
  console.log('Chain ID:', SEPOLIA_CHAIN_ID)
  console.log('Environment variables:')
  console.log('  NEXT_PUBLIC_FUNDME_PLATFORM_ADDRESS:', FUNDME_PLATFORM_ADDRESS)
  console.log('  NEXT_PUBLIC_FUNDME_TOKEN_ADDRESS:', FUNDME_TOKEN_ADDRESS)
  console.log('========================')
  
  // 验证合约地址
  if (!FUNDME_PLATFORM_ADDRESS || FUNDME_PLATFORM_ADDRESS === '0x0000000000000000000000000000000000000000' || FUNDME_PLATFORM_ADDRESS === '') {
    throw new Error('FundMePlatform合约地址未配置，请检查环境变量 NEXT_PUBLIC_FUNDME_PLATFORM_ADDRESS')
  }
  
  console.log('使用合约地址:', FUNDME_PLATFORM_ADDRESS)
  
  const contract = new ethers.Contract(
    FUNDME_PLATFORM_ADDRESS,
    FUNDME_PLATFORM_ABI,
    signer || provider
  )
  return contract
}

// 获取代币合约实例
export function getTokenContract(signer?: ethers.Signer) {
  const ethereum = checkEthereum()
  const provider = new ethers.BrowserProvider(ethereum)
  
  if (!FUNDME_TOKEN_ADDRESS || FUNDME_TOKEN_ADDRESS === '0x0000000000000000000000000000000000000000' || FUNDME_TOKEN_ADDRESS === '') {
    throw new Error('FundMeToken合约地址未配置，请检查环境变量 NEXT_PUBLIC_FUNDME_TOKEN_ADDRESS')
  }
  
  const contract = new ethers.Contract(
    FUNDME_TOKEN_ADDRESS,
    FUNDME_TOKEN_ABI,
    signer || provider
  )
  return contract
}

// ========== 募捐活动相关函数 ==========

// 创建募捐活动
export async function createCampaign(
  description: string,
  targetAmount: string, // KNS 金额字符串
  durationInDays: number,
  nftFrameworkCID: string
) {
  try {
    const ethereum = checkEthereum()
    const provider = new ethers.BrowserProvider(ethereum)
    const signer = await provider.getSigner()
    
    // 先验证合约是否部署成功
    console.log('=== 验证合约部署状态 ===')
    const verification = await verifyContract()
    if (!verification.success) {
      throw new Error(`合约验证失败: ${verification.error}`)
    }
    
    const contract = getContract(signer)
    
    // 将 KNS 金额转换为 Wei
    const targetAmountWei = ethers.parseEther(targetAmount)
    
    console.log('=== 合约调用参数 ===')
    console.log('description:', description)
    console.log('targetAmountWei:', targetAmountWei.toString()) // KNS (Wei)
    console.log('durationInDays:', durationInDays)
    console.log('nftFrameworkCID:', nftFrameworkCID)
    console.log('==================')
    
    const tx = await contract.createCampaign(
      description,
      targetAmountWei,
      durationInDays,
      nftFrameworkCID
    )
    
    const receipt = await tx.wait()
    
    // 解析事件获取活动ID
    const event = receipt.logs.find((log: any) => 
      log.fragment?.name === 'CampaignCreated'
    )
    
    if (event) {
      const campaignId = event.args[0]
      return { success: true, campaignId: campaignId.toString() }
    }
    
    return { success: true, campaignId: null }
  } catch (error: any) {
    console.error('创建募捐活动失败:', error)
    return { success: false, error: error.message || 'Unknown error occurred' }
  }
}

// 获取所有募捐活动
export async function getAllCampaigns() {
  try {
    const contract = getContract()
    const nextId = await contract.nextCampaignId()
    const campaigns = []
    
    for (let i = 0; i < nextId; i++) {
      const campaign = await contract.campaigns(i)
      campaigns.push({
        id: campaign.id.toString(),
        creator: campaign.creator,
        description: campaign.description,
        nftFrameworkCID: campaign.nftFrameworkCID,
        targetAmount: ethers.formatEther(campaign.targetAmount),
        totalDonated: ethers.formatEther(campaign.totalDonated),
        deadline: new Date(Number(campaign.deadline) * 1000),
        withdrawn: campaign.withdrawn,
        refunded: campaign.refunded,
        paused: campaign.paused
      })
    }
    
    return campaigns
  } catch (error: any) {
    console.error('获取募捐活动失败:', error)
    return []
  }
}

// 代币捐赠（替代ETH捐赠）
export async function donateTokens(campaignId: string, amount: string) {
  try {
    const ethereum = checkEthereum()
    const provider = new ethers.BrowserProvider(ethereum)
    const signer = await provider.getSigner()
    const contract = getContract(signer)
    
    const amountWei = ethers.parseEther(amount)
    
    const tx = await contract.donateTokens(campaignId, amountWei)
    await tx.wait()
    
    return { success: true }
  } catch (error: any) {
    console.error('代币捐赠失败:', error)
    return { success: false, error: error.message || 'Unknown error occurred' }
  }
}

// 提现
export async function withdrawCampaign(campaignId: string) {
  try {
    const ethereum = checkEthereum()
    const provider = new ethers.BrowserProvider(ethereum)
    const signer = await provider.getSigner()
    const contract = getContract(signer)
    
    const tx = await contract.withdraw(campaignId)
    await tx.wait()
    
    return { success: true }
  } catch (error: any) {
    console.error('提现失败:', error)
    return { success: false, error: error.message || 'Unknown error occurred' }
  }
}

// 退款
export async function refundCampaign(campaignId: string) {
  try {
    const ethereum = checkEthereum()
    const provider = new ethers.BrowserProvider(ethereum)
    const signer = await provider.getSigner()
    const contract = getContract(signer)
    
    const tx = await contract.refund(campaignId)
    await tx.wait()
    
    return { success: true }
  } catch (error: any) {
    console.error('退款失败:', error)
    return { success: false, error: error.message || 'Unknown error occurred' }
  }
}

// 获取单个活动信息
export async function getCampaign(campaignId: string) {
  try {
    const contract = getContract()
    const campaign = await contract.campaigns(campaignId)
    
    return {
      id: campaign.id.toString(),
      creator: campaign.creator,
      description: campaign.description,
      nftFrameworkCID: campaign.nftFrameworkCID,
      targetAmount: ethers.formatEther(campaign.targetAmount),
      totalDonated: ethers.formatEther(campaign.totalDonated),
      deadline: new Date(Number(campaign.deadline) * 1000),
      withdrawn: campaign.withdrawn,
      refunded: campaign.refunded,
      paused: campaign.paused
    }
  } catch (error: any) {
    console.error('获取活动信息失败:', error)
    return null
  }
}

// 获取活动捐赠记录
export async function getCampaignDonations(campaignId: string) {
  try {
    const contract = getContract()
    const donations = await contract.getDonations(campaignId)
    
    return donations.map((donation: any) => ({
      donor: donation.donor,
      amount: ethers.formatEther(donation.amount)
    }))
  } catch (error: any) {
    console.error('获取捐赠记录失败:', error)
    return []
  }
}

// ========== 代币相关函数 ==========

// 铸造代币
export async function mintTokens(amount: string) {
  try {
    const ethereum = checkEthereum()
    const provider = new ethers.BrowserProvider(ethereum)
    const signer = await provider.getSigner()
    const contract = getContract(signer)
    
    const amountWei = ethers.parseEther(amount)
    
    const tx = await contract.mintTokens(amountWei)
    await tx.wait()
    
    return { success: true }
  } catch (error: any) {
    console.error('铸造代币失败:', error)
    return { success: false, error: error.message || 'Unknown error occurred' }
  }
}

// 获取代币信息
export async function getTokenInfo() {
  try {
    const contract = getContract()
    return await contract.getTokenInfo()
  } catch (error: any) {
    console.error('获取代币信息失败:', error)
    return null
  }
}

// 获取用户代币余额
export async function getUserTokenBalance(address: string) {
  try {
    const ethereum = checkEthereum()
    const provider = new ethers.BrowserProvider(ethereum)
    const tokenContract = new ethers.Contract(FUNDME_TOKEN_ADDRESS, FUNDME_TOKEN_ABI, provider)
    
    return await tokenContract.balanceOf(address)
  } catch (error: any) {
    console.error('获取用户代币余额失败:', error)
    return BigInt(0)
  }
}

// ========== 证书相关函数 ==========

// 创建证书
export async function createCertificate(
  title: string,
  description: string,
  icon: string,
  rarity: 'common' | 'rare' | 'epic' | 'legendary',
  conditionTypes: string[],
  targets: number[],
  descriptions: string[]
) {
  try {
    const ethereum = checkEthereum()
    const provider = new ethers.BrowserProvider(ethereum)
    const signer = await provider.getSigner()
    const contract = getContract(signer)
    
    const tx = await contract.createCertificate(
      title,
      description,
      icon,
      rarity,
      conditionTypes,
      targets,
      descriptions
    )
    
    await tx.wait()
    return { success: true }
  } catch (error: any) {
    console.error('创建证书失败:', error)
    return { success: false, error: error.message || 'Unknown error occurred' }
  }
}

// 获取所有证书
export async function getAllCertificates(): Promise<Certificate[]> {
  try {
    const contract = getContract()
    
    // 首先获取所有证书的基本信息（ID列表）
    const basicResult = await contract.getAllCertificates()
    const [ids, titles, descriptions, icons, rarities, isActives, createdAts] = basicResult
    
    // 为每个证书获取完整信息（包括条件）
    const certificates = await Promise.all(
      ids.map(async (id: any) => {
        try {
          const fullResult = await contract.getCertificateWithConditions(id)
          const [certId, title, description, icon, rarity, isActive, createdAt, conditionTypes, targets, conditionDescriptions] = fullResult
          
          return {
            _id: certId.toString(),
            title: title || '',
            description: description || '',
            icon: icon || '',
            rarity: (rarity || 'common') as 'common' | 'rare' | 'epic' | 'legendary',
            conditions: conditionTypes.map((type: string, index: number) => ({
              type: type as 'projects_created' | 'donations_made' | 'donation_amount' | 'projects_supported' | 'community_engagement' | 'first_donation' | 'monthly_donor' | 'milestone_donor',
              target: Number(targets[index] || 0),
              current: 0, // 当前进度需要单独计算
              description: conditionDescriptions[index] || ''
            })),
            isActive: isActive || false,
            createdAt: new Date(Number(createdAt || 0) * 1000).toISOString(),
            updatedAt: new Date(Number(createdAt || 0) * 1000).toISOString()
          }
        } catch (error) {
          console.error(`获取证书 ${id} 详情失败:`, error)
          // 如果获取详情失败，返回基本信息
          const index = ids.indexOf(id)
          return {
            _id: id.toString(),
            title: titles[index] || '',
            description: descriptions[index] || '',
            icon: icons[index] || '',
            rarity: (rarities[index] || 'common') as 'common' | 'rare' | 'epic' | 'legendary',
            conditions: [],
            isActive: isActives[index] || false,
            createdAt: new Date(Number(createdAts[index] || 0) * 1000).toISOString(),
            updatedAt: new Date(Number(createdAts[index] || 0) * 1000).toISOString()
          }
        }
      })
    )
    
    return certificates
  } catch (error: any) {
    console.error('获取证书列表失败:', error)
    return []
  }
}

// 更新证书状态
export async function updateCertificateStatus(certificateId: string, isActive: boolean) {
  try {
    const ethereum = checkEthereum()
    const provider = new ethers.BrowserProvider(ethereum)
    const signer = await provider.getSigner()
    const contract = getContract(signer)
    
    const tx = await contract.updateCertificateStatus(certificateId, isActive)
    await tx.wait()
    
    return { success: true }
  } catch (error: any) {
    console.error('更新证书状态失败:', error)
    return { success: false, error: error.message || 'Unknown error occurred' }
  }
}

// 检查用户是否有证书
export async function userHasCertificate(userAddress: string, certificateId: string) {
  try {
    const contract = getContract()
    return await contract.userHasCertificate(userAddress, certificateId)
  } catch (error: any) {
    console.error('检查用户证书失败:', error)
    return false
  }
}

// 获取用户的所有证书
export async function getUserCertificates(userAddress: string): Promise<Certificate[]> {
  try {
    const contract = getContract()
    
    // 先获取用户证书的基本信息
    const userCerts = await contract.getUserCertificates(userAddress)
    
    // 为每个证书获取完整信息
    const certificates = await Promise.all(
      userCerts.map(async (userCert: any) => {
        try {
          // 获取证书的完整信息
          const certDetails = await contract.getCertificateWithConditions(userCert.certificateId)
          const [certId, title, description, icon, rarity, isActive, createdAt, conditionTypes, targets, conditionDescriptions] = certDetails
          
          return {
            _id: userCert.certificateId.toString(),
            title: title || '',
            description: description || '',
            icon: icon || '',
            rarity: (rarity || 'common') as 'common' | 'rare' | 'epic' | 'legendary',
            conditions: conditionTypes.map((type: string, index: number) => ({
              type: type as 'projects_created' | 'donations_made' | 'donation_amount' | 'projects_supported' | 'community_engagement' | 'first_donation' | 'monthly_donor' | 'milestone_donor',
              target: Number(targets[index] || 0),
              current: Number(userCert.progress[index] || 0),
              description: conditionDescriptions[index] || ''
            })),
            isActive: isActive || false,
            createdAt: new Date(Number(createdAt || 0) * 1000).toISOString(),
            updatedAt: new Date(Number(userCert.claimedAt || 0) * 1000).toISOString(),
            tokenId: userCert.tokenId.toString(),
            claimedAt: Number(userCert.claimedAt || 0), // 转换为数字类型
            isClaimed: userCert.isClaimed
          }
        } catch (error) {
          console.error(`获取证书 ${userCert.certificateId} 详情失败:`, error)
          // 如果获取详情失败，返回基本信息
          return {
            _id: userCert.certificateId.toString(),
            title: `证书 #${userCert.certificateId}`,
            description: '证书详情获取失败',
            icon: '',
            rarity: 'common' as 'common' | 'rare' | 'epic' | 'legendary',
            conditions: [],
            isActive: false,
            createdAt: new Date(Number(userCert.claimedAt || 0) * 1000).toISOString(),
            updatedAt: new Date(Number(userCert.claimedAt || 0) * 1000).toISOString(),
            tokenId: userCert.tokenId.toString(),
            claimedAt: Number(userCert.claimedAt || 0), // 转换为数字类型
            isClaimed: userCert.isClaimed
          }
        }
      })
    )
    
    return certificates
  } catch (error: any) {
    console.error('获取用户证书失败:', error)
    return []
  }
}

// 检查证书资格
export async function checkCertificateEligibility(userAddress: string, certificateId: string) {
  try {
    const contract = getContract()
    return await contract.checkCertificateEligibility(userAddress, certificateId)
  } catch (error: any) {
    console.error('检查证书资格失败:', error)
    return false
  }
}

// 铸造证书
export async function mintCertificate(certificateId: string) {
  try {
    const ethereum = checkEthereum()
    const provider = new ethers.BrowserProvider(ethereum)
    const signer = await provider.getSigner()
    const contract = getContract(signer)
    
    // 确保 certificateId 是正确的数字格式
    const certificateIdNumber = parseInt(certificateId, 10)
    if (isNaN(certificateIdNumber)) {
      throw new Error('Invalid certificate ID')
    }
    
    console.log(' 开始铸造证书NFT...')
    console.log('证书ID:', certificateIdNumber)
    
    // 发送铸造交易
    const tx = await contract.mintCertificate(certificateIdNumber)
    console.log('📝 交易已发送，哈希:', tx.hash)
    
    // 等待交易确认
    console.log('⏳ 等待交易确认...')
    const receipt = await tx.wait()
    console.log('✅ 交易已确认，区块号:', receipt.blockNumber)
    
    // 模拟铸造动画效果
    await simulateMintingAnimation()
    
    return { 
      success: true, 
      txHash: tx.hash,
      blockNumber: receipt.blockNumber,
      gasUsed: receipt.gasUsed?.toString()
    }
  } catch (error: any) {
    console.error('铸造证书失败:', error)
    return { success: false, error: error.message || 'Unknown error occurred' }
  }
}

// 模拟铸造动画效果
async function simulateMintingAnimation(): Promise<void> {
  return new Promise((resolve) => {
    // 创建铸造动画元素
    const animationContainer = document.createElement('div')
    animationContainer.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.8);
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      z-index: 9999;
      color: white;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    `
    
    // 创建动画内容
    const animationContent = document.createElement('div')
    animationContent.style.cssText = `
      text-align: center;
      padding: 2rem;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      border-radius: 20px;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
      max-width: 400px;
      width: 90%;
    `
    
    // 创建旋转的NFT图标
    const nftIcon = document.createElement('div')
    nftIcon.innerHTML = '🎖️'
    nftIcon.style.cssText = `
      font-size: 4rem;
      margin-bottom: 1rem;
      animation: spin 2s linear infinite;
    `
    
    // 创建标题
    const title = document.createElement('h2')
    title.textContent = '正在铸造证书NFT...'
    title.style.cssText = `
      margin: 0 0 1rem 0;
      font-size: 1.5rem;
      font-weight: bold;
    `
    
    // 创建进度条
    const progressContainer = document.createElement('div')
    progressContainer.style.cssText = `
      width: 100%;
      height: 8px;
      background: rgba(255, 255, 255, 0.3);
      border-radius: 4px;
      overflow: hidden;
      margin-bottom: 1rem;
    `
    
    const progressBar = document.createElement('div')
    progressBar.style.cssText = `
      height: 100%;
      background: linear-gradient(90deg, #4facfe 0%, #00f2fe 100%);
      border-radius: 4px;
      width: 0%;
      transition: width 0.3s ease;
    `
    
    progressContainer.appendChild(progressBar)
    
    // 创建状态文本
    const statusText = document.createElement('p')
    statusText.textContent = '连接区块链网络...'
    statusText.style.cssText = `
      margin: 0;
      font-size: 0.9rem;
      opacity: 0.8;
    `
    
    // 组装元素
    animationContent.appendChild(nftIcon)
    animationContent.appendChild(title)
    animationContent.appendChild(progressContainer)
    animationContent.appendChild(statusText)
    animationContainer.appendChild(animationContent)
    
    // 添加CSS动画
    const style = document.createElement('style')
    style.textContent = `
      @keyframes spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      @keyframes pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.5; }
      }
    `
    document.head.appendChild(style)
    
    // 添加到页面
    document.body.appendChild(animationContainer)
    
    // 模拟铸造过程
    const steps = [
      { progress: 20, text: '连接区块链网络...' },
      { progress: 40, text: '验证证书条件...' },
      { progress: 60, text: '生成NFT元数据...' },
      { progress: 80, text: '铸造到您的钱包...' },
      { progress: 100, text: '铸造完成！' }
    ]
    
    let currentStep = 0
    
    const updateProgress = () => {
      if (currentStep < steps.length) {
        const step = steps[currentStep]
        progressBar.style.width = `${step.progress}%`
        statusText.textContent = step.text
        
        currentStep++
        setTimeout(updateProgress, 800)
      } else {
        // 铸造完成，显示成功效果
        setTimeout(() => {
          // 添加成功动画
          nftIcon.innerHTML = '✨'
          nftIcon.style.animation = 'pulse 1s ease-in-out'
          title.textContent = '铸造成功！'
          title.style.color = '#4ade80'
          statusText.textContent = '您的证书NFT已成功铸造到钱包！'
          statusText.style.color = '#4ade80'
          
          // 3秒后移除动画
          setTimeout(() => {
            document.body.removeChild(animationContainer)
            document.head.removeChild(style)
            resolve()
          }, 3000)
        }, 500)
      }
    }
    
    // 开始动画
    setTimeout(updateProgress, 500)
  })
}

// 获取用户统计信息
export async function getUserStats(userAddress: string) {
  try {
    const contract = getContract()
    return await contract.getUserStats(userAddress)
  } catch (error: any) {
    console.error('获取用户统计失败:', error)
    return null
  }
}

// ========== 通用函数 ==========

// 检查用户是否为管理员
export async function checkIsAdmin(address: string) {
  try {
    const contract = getContract()
    const isAdmin = await contract.isAdmin(address)
    return isAdmin
  } catch (error) {
    console.error('检查管理员权限失败:', error)
    return false
  }
}

// 获取合约 owner
export async function getContractOwner() {
  try {
    const contract = getContract()
    const owner = await contract.getOwner()
    return owner
  } catch (error) {
    console.error('获取合约 owner 失败:', error)
    return null
  }
}

// 获取平台统计信息
export async function getPlatformStats() {
  try {
    const contract = getContract()
    return await contract.getPlatformStats()
  } catch (error: any) {
    console.error('获取平台统计失败:', error)
    return null
  }
}

// 验证合约是否部署成功
export async function verifyContract() {
  try {
    const ethereum = checkEthereum()
    const provider = new ethers.BrowserProvider(ethereum)
    const config = {
      address: FUNDME_PLATFORM_ADDRESS,
      abi: FUNDME_PLATFORM_ABI
    }
    
    console.log('=== 验证合约部署 ===')
    console.log('合约地址:', config.address)
    
    // 检查合约代码是否存在
    const code = await provider.getCode(config.address)
    console.log('合约代码长度:', code.length)
    console.log('是否有合约代码:', code !== '0x')
    
    if (code === '0x') {
      throw new Error('合约地址上没有部署任何代码')
    }
    
    // 尝试调用一个简单的 view 函数
    const contract = new ethers.Contract(config.address, config.abi, provider)
    
    try {
      const owner = await contract.getOwner()
      console.log('合约所有者:', owner)
    } catch (error) {
      console.error('调用 getOwner 失败:', error)
    }
    
    try {
      const nextCampaignId = await contract.nextCampaignId()
      console.log('下一个活动ID:', nextCampaignId.toString())
    } catch (error) {
      console.error('调用 nextCampaignId 失败:', error)
    }
    
    console.log('合约验证完成')
    return { success: true }
  } catch (error: any) {
    console.error('合约验证失败:', error)
    return { success: false, error: error.message }
  }
}

