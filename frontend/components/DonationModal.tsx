'use client'

import { useState, useEffect } from 'react'
import { X, Coins, Heart, AlertCircle, Wallet } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuth } from '@/contexts/AuthContext'
import { 
  getFundMePlatformContract, 
  connectWallet, 
  checkNetwork, 
  switchToCorrectNetwork,
  getCurrentAccount,
  getCampaignInfo,
  getNextCampaignId
} from '@/lib/web3'
import { ethers } from 'ethers'
import toast from 'react-hot-toast'

interface Project {
  _id: string
  id: string
  title: string
  description: string
  imageUrl: string
  targetAmount: number
  currentAmount: number
  donors?: number
  deadline: string
  category: string
  createdAt?: string // 添加 createdAt 属性
  creator: {
    _id: string
    name: string
    email: string
  }
  donations?: any[]
  blockchainData?: {
    campaignId: number
    nftFrameworkCID: string
    durationInDays: number
  }
}

interface DonationModalProps {
  project: Project
  onClose: () => void
  onSuccess: () => void
}

export default function DonationModal({ project, onClose, onSuccess }: DonationModalProps) {
  const { user, connectWallet, checkWalletConnection } = useAuth()
  const [amount, setAmount] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [walletConnected, setWalletConnected] = useState(false)
  const [walletAddress, setWalletAddress] = useState('')
  const [tokenBalance, setTokenBalance] = useState('0')
  const [tokenInfo, setTokenInfo] = useState({ name: 'KindnessCoin', symbol: 'KNS', decimals: 18 })
  const [approvalLoading, setApprovalLoading] = useState(false)
  const [tokenContractAddress, setTokenContractAddress] = useState('')
  const [isCheckingWallet, setIsCheckingWallet] = useState(true)

  // 修改预设金额为代币数量
  const presetAmounts = [10, 50, 100, 500, 1000]

  // FundMeToken 合约 ABI
  const fundMeTokenABI = [
    "function name() view returns (string)",
    "function symbol() view returns (string)",
    "function totalSupply() view returns (uint256)",
    "function balanceOf(address owner) view returns (uint256)",
    "function allowance(address owner, address spender) view returns (uint256)",
    "function approve(address spender, uint256 amount) returns (bool)",
    "function transferFrom(address from, address to, uint256 amount) returns (bool)",
    "function mint(uint256 amount) external",
    "function burn(uint256 amount) external",
    "event Transfer(address indexed from, address indexed to, uint256 value)",
    "event Approval(address indexed owner, address indexed spender, uint256 value)",
    "event Minted(address indexed to, uint256 amount)"
  ]

  // 自动检测钱包连接状态
  useEffect(() => {
    const checkWalletStatus = async () => {
      try {
        setIsCheckingWallet(true)
        
        // 检查用户是否已连接钱包
        if (user?.walletAddress) {
          // 检查当前连接的钱包地址是否与用户绑定的地址一致
          const isWalletConnected = await checkWalletConnection()
          if (isWalletConnected) {
            setWalletAddress(user.walletAddress)
            setWalletConnected(true)
            await loadTokenInfo()
            await loadTokenBalance(user.walletAddress)
            console.log('钱包已自动连接:', user.walletAddress)
          } else {
            console.log('钱包地址不匹配，需要重新连接')
            setWalletConnected(false)
          }
        } else {
          console.log('用户未绑定钱包地址')
          setWalletConnected(false)
        }
      } catch (error) {
        console.error('检查钱包状态失败:', error)
        setWalletConnected(false)
      } finally {
        setIsCheckingWallet(false)
      }
    }

    checkWalletStatus()
  }, [user, checkWalletConnection])

  // 手动连接钱包
  const handleConnectWallet = async () => {
    try {
      const connected = await connectWallet()
      if (connected) {
        const address = await getCurrentAccount()
        setWalletAddress(address)
        setWalletConnected(true)
        await loadTokenInfo()
        await loadTokenBalance(address)
        toast.success('钱包连接成功')
      } else {
        toast.error('请安装MetaMask并连接钱包')
      }
    } catch (error) {
      console.error('连接钱包失败:', error)
      toast.error('连接钱包失败')
    }
  }

  // 加载代币信息 - 直接从 FundMeToken 合约获取
  const loadTokenInfo = async () => {
    try {
      // 直接使用环境变量中的代币合约地址
      const tokenAddress = process.env.NEXT_PUBLIC_FUNDME_TOKEN_ADDRESS
      if (!tokenAddress) {
        console.error('代币合约地址未配置：NEXT_PUBLIC_FUNDME_TOKEN_ADDRESS')
        return
      }
      
      setTokenContractAddress(tokenAddress)
      console.log('使用代币合约地址:', tokenAddress)
      
      // 然后直接与 FundMeToken 合约交互
      const provider = new ethers.BrowserProvider(window.ethereum)
      const tokenContract = new ethers.Contract(tokenAddress, fundMeTokenABI, provider)
      
      const [name, symbol, totalSupply] = await Promise.all([
        tokenContract.name(),
        tokenContract.symbol(),
        tokenContract.totalSupply()
      ])
      
      setTokenInfo({ name, symbol, decimals: 18 })
      console.log('代币信息:', { name, symbol, totalSupply: ethers.formatEther(totalSupply) })
    } catch (error) {
      console.error('获取代币信息失败:', error)
    }
  }

  // 加载用户代币余额 - 直接从 FundMeToken 合约获取
  const loadTokenBalance = async (address: string) => {
    try {
      // 直接使用环境变量，不依赖状态变量
      const tokenAddress = process.env.NEXT_PUBLIC_FUNDME_TOKEN_ADDRESS
      if (!tokenAddress) {
        console.error('代币合约地址未配置')
        return
      }
      
      const provider = new ethers.BrowserProvider(window.ethereum)
      const tokenContract = new ethers.Contract(tokenAddress, fundMeTokenABI, provider)
      
      const balance = await tokenContract.balanceOf(address)
      const formattedBalance = ethers.formatEther(balance)
      setTokenBalance(formattedBalance)
      
      console.log('用户代币余额:', formattedBalance, tokenInfo.symbol)
      console.log('原始余额 (wei):', balance.toString())
      console.log('代币合约地址:', tokenAddress)
      console.log('查询地址:', address)
    } catch (error) {
      console.error('获取代币余额失败:', error)
    }
  }

  // 检查网络
  const checkAndSwitchNetwork = async () => {
    const isCorrectNetwork = await checkNetwork()
    if (!isCorrectNetwork) {
      const switched = await switchToCorrectNetwork()
      if (!switched) {
        toast.error('请切换到正确的网络 (Sepolia Testnet)')
        return false
      }
    }
    return true
  }

  // 修改第208-250行的授权逻辑，简化为只检查授权额度
  const checkAndApproveTokens = async (amount: string) => {
    try {
      const tokenAddress = process.env.NEXT_PUBLIC_FUNDME_TOKEN_ADDRESS
      if (!tokenAddress) {
        toast.error('代币合约地址未获取')
        return false
      }

      const platformContract = await getFundMePlatformContract()
      const provider = new ethers.BrowserProvider(window.ethereum)
      const tokenContract = new ethers.Contract(tokenAddress, fundMeTokenABI, provider)
      
      const weiAmount = ethers.parseEther(amount)
      
      // 检查用户余额
      const userBalance = await tokenContract.balanceOf(walletAddress)
      console.log('用户代币余额:', ethers.formatEther(userBalance))
      console.log('需要捐赠金额:', ethers.formatEther(weiAmount))
      
      if (userBalance < weiAmount) {
        toast.error('代币余额不足')
        return false
      }
      
      // 检查当前授权额度
      const currentAllowance = await tokenContract.allowance(walletAddress, platformContract.target)
      console.log('当前授权额度:', ethers.formatEther(currentAllowance))
      console.log('需要授权额度:', ethers.formatEther(weiAmount))
      
      // 如果授权不足，提示用户联系管理员
      if (currentAllowance < weiAmount) {
        toast.error('授权额度不足，请联系管理员设置授权额度')
        return false
      }
      
      console.log('授权额度充足，可以继续捐赠')
      return true
      
    } catch (error) {
      console.error('检查授权失败:', error)
      toast.error('检查授权失败')
      return false
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    const donationAmount = parseFloat(amount)
    if (!donationAmount || donationAmount <= 0) {
      toast.error('请输入有效的捐赠金额')
      return
    }

    // 检查钱包连接
    if (!walletConnected) {
      toast.error('请先连接钱包')
      return
    }

    // 检查网络
    const networkOk = await checkAndSwitchNetwork()
    if (!networkOk) {
      return
    }

    // 检查代币余额
    const userBalance = parseFloat(tokenBalance)
    if (userBalance < donationAmount) {
      toast.error(`代币余额不足，当前余额: ${userBalance} ${tokenInfo.symbol}`)
      return
    }

    setLoading(true)

    try {
      // 从blockchainData中获取campaignId
      const campaignId = project.blockchainData?.campaignId

      // 检查项目是否有区块链数据
      if (!project.blockchainData || campaignId === undefined || campaignId === null) {
        toast.error('此项目不是通过区块链创建的，无法进行代币捐赠')
        return
      }

      // 确保 campaignId 是数字类型
      const numericCampaignId = Number(campaignId)
      if (isNaN(numericCampaignId)) {
        toast.error('无效的活动ID格式')
        return
      }

      console.log('使用的campaignId:', numericCampaignId, '类型:', typeof numericCampaignId)
      
      // 获取下一个活动ID来验证是否有活动存在
      const nextId = await getNextCampaignId()
      console.log('下一个活动ID:', nextId)
      
      // 验证campaignId是否有效
      if (numericCampaignId >= nextId) {
        console.error('campaignId验证失败:', { campaignId: numericCampaignId, nextId })
        toast.error('无效的活动ID，请确保项目是通过区块链创建的')
        return
      }
      
      // 获取活动信息进行验证
      const campaignInfo = await getCampaignInfo(numericCampaignId)
      if (!campaignInfo) {
        toast.error('找不到对应的智能合约活动，请确保项目是通过区块链创建的')
        return
      }
      
      console.log('智能合约中的活动信息:', campaignInfo)
      
      // 检查活动是否已结束
      const now = new Date().getTime()
      const deadline = new Date(campaignInfo.deadline).getTime()
      if (now >= deadline) {
        toast.error('募捐活动已结束，无法捐赠')
        return
      }

      // 检查并设置代币授权
      const approvalOk = await checkAndApproveTokens(amount)
      if (!approvalOk) {
        return
      }

      // 调用智能合约进行代币捐赠
      const contract = await getFundMePlatformContract()
      const weiAmount = ethers.parseEther(amount)

      console.log(`调用合约 donateTokens(${numericCampaignId}, ${weiAmount})`)

      // 调用合约的donateTokens函数
      const tx = await contract.donateTokens(numericCampaignId, weiAmount)

      toast.success('交易已提交，等待确认...')

      // 等待交易确认
      const receipt = await tx.wait()
      
      if (receipt.status === 1) {
        toast.success('代币捐赠成功！感谢您的爱心捐助')
        
        // 更新代币余额
        await loadTokenBalance(walletAddress)
        
        // 同时保存到后端数据库
        try {
          await api.post('/donations', {
            projectId: project.id,
            amount: donationAmount,
            message: message.trim() || undefined,
            transactionHash: receipt.hash,
            campaignId: numericCampaignId,
            tokenType: tokenInfo.symbol
          })
        } catch (backendError) {
          console.warn('后端保存失败，但区块链交易成功:', backendError)
        }
        
        onSuccess()
      } else {
        toast.error('交易失败')
      }
    } catch (error: any) {
      console.error('捐赠失败:', error)
      
      // 处理常见的合约错误
      if (error.code === 'ACTION_REJECTED') {
        toast.error('用户取消了交易')
      } else if (error.message?.includes('insufficient funds') || error.message?.includes('B')) {
        toast.error('代币余额不足')
      } else if (error.message?.includes('The event has ended') || error.message?.includes('C')) {
        toast.error('募捐活动已结束')
      } else if (error.message?.includes('Campaign not approved') || error.message?.includes('D')) {
        toast.error('项目尚未通过审批')
      } else if (error.message?.includes('A')) {
        toast.error('捐赠金额必须大于0')
      } else {
        toast.error('捐赠失败，请重试')
      }
    } finally {
      setLoading(false)
    }
  }

  const progress = (project.currentAmount / project.targetAmount) * 100

  // 如果正在检查钱包状态，显示加载状态
  if (isCheckingWallet) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-lg max-w-md w-full p-6">
          <div className="flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mr-3"></div>
            <span className="text-gray-600">正在检查钱包连接状态...</span>
          </div>
        </div>
      </div>
    )
  }

  console.log('=== 项目数据调试信息 ===')
  console.log('完整项目数据:', project)
  console.log('blockchainData:', project.blockchainData)
  console.log('campaignId 原始值:', project.blockchainData?.campaignId)
  console.log('campaignId 类型:', typeof project.blockchainData?.campaignId)
  console.log('项目ID:', project._id)
  console.log('项目标题:', project.title)
  console.log('项目创建时间:', project.createdAt)
  console.log('========================')

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          {/* 头部 */}
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-gray-900">代币捐赠</h2>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          {/* 钱包连接状态 */}
          {!walletConnected ? (
            <div className="mb-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
              <div className="flex items-center mb-2">
                <AlertCircle className="h-5 w-5 text-yellow-600 mr-2" />
                <span className="text-sm font-medium text-yellow-800">需要连接钱包</span>
              </div>
              <p className="text-sm text-yellow-700 mb-3">
                捐赠需要使用MetaMask钱包进行代币转账
              </p>
              <button
                onClick={handleConnectWallet}
                className="w-full bg-yellow-600 text-white py-2 px-4 rounded-lg hover:bg-yellow-700 transition-colors"
              >
                连接MetaMask钱包
              </button>
            </div>
          ) : (
            <div className="mb-6 p-3 bg-green-50 border border-green-200 rounded-lg">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-green-800">钱包已连接</span>
                <span className="text-xs text-green-600 font-mono">
                  {walletAddress.slice(0, 6)}...{walletAddress.slice(-4)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-green-700">代币余额:</span>
                <span className="font-semibold text-green-800">
                  {parseFloat(tokenBalance).toFixed(2)} KNS
                </span>
              </div>
            </div>
          )}

          {/* 项目信息 */}
          <div className="mb-6">
            <h3 className="font-semibold text-gray-900 mb-2">{project.title}</h3>
            <div className="space-y-2 text-sm text-gray-600">
              <div className="flex justify-between">
                <span>目标金额</span>
                <span>{project.targetAmount} KNS</span>
              </div>
              <div className="flex justify-between">
                <span>已筹集</span>
                <span className="text-primary-600">{project.currentAmount} KNS</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-primary-600 h-2 rounded-full"
                  style={{ width: `${Math.min(progress, 100)}%` }}
                ></div>
              </div>
              <div className="text-center text-xs text-gray-500">
                {progress.toFixed(1)}% 完成
              </div>
            </div>
          </div>

          {/* 捐赠表单 */}
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* 金额选择 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">
                选择捐赠金额 (KNS)
              </label>
              <div className="grid grid-cols-3 gap-2 mb-3">
                {presetAmounts.map((presetAmount) => (
                  <button
                    key={presetAmount}
                    type="button"
                    onClick={() => setAmount(presetAmount.toString())}
                    className={`py-2 px-3 rounded-lg border text-sm font-medium transition-colors ${
                      amount === presetAmount.toString()
                        ? 'border-primary-600 bg-primary-50 text-primary-600'
                        : 'border-gray-300 text-gray-700 hover:border-gray-400'
                    }`}
                  >
                    {presetAmount}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Coins className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={`输入自定义金额 (KNS)`}
                  className="input-field pl-10"
                  min="1"
                  step="1"
                />
              </div>
            </div>

            {/* 留言 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                留言（可选）
              </label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="写下您的祝福或留言..."
                className="input-field resize-none"
                rows={3}
                maxLength={200}
              />
              <div className="text-xs text-gray-500 text-right mt-1">
                {message.length}/200
              </div>
            </div>

            {/* 确认信息 */}
            {amount && (
              <div className="bg-gray-50 rounded-lg p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">捐赠金额</span>
                  <span className="font-semibold text-primary-600">
                    {parseFloat(amount) || 0} KNS
                  </span>
                </div>
                <div className="text-xs text-gray-500 mt-2">
                  <Heart className="h-3 w-3 inline mr-1" />
                  您的捐赠将通过智能合约直接转账
                </div>
              </div>
            )}

            {/* 提交按钮 */}
            <div className="flex space-x-3">
              <button
                type="button"
                onClick={onClose}
                className="btn-secondary flex-1"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={loading || !amount || !walletConnected || approvalLoading}
                className="btn-primary flex-1 flex items-center justify-center disabled:opacity-50"
              >
                {loading || approvalLoading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    {approvalLoading ? '授权中...' : '处理中...'}
                  </>
                ) : (
                  <>
                    <Heart className="h-4 w-4 mr-2" />
                    确认捐赠
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}

