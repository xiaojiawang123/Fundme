'use client'

import { useState, useEffect } from 'react'
import { Eye, Users, DollarSign, TrendingUp } from 'lucide-react'
import { getContract } from '@/lib/contract'
import { api } from '@/lib/api'
import { ethers } from 'ethers'

// 添加捐赠记录类型定义
interface DonationRecord {
  _id: string
  projectId: string
  donorName: string
  projectTitle: string
  amount: number
  type: string
  createdAt: string
}

interface DashboardStats {
  totalProjects: number
  totalUsers: number
  totalDonations: number
  totalAmount: number
  activeProjects: number
  completedProjects: number
  recentDonations: any[]
  monthlyStats: any[]
}

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats>({
    totalProjects: 0,
    totalUsers: 0,
    totalDonations: 0,
    totalAmount: 0,
    activeProjects: 0,
    completedProjects: 0,
    recentDonations: [],
    monthlyStats: []
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string>('')
  const [debugInfo, setDebugInfo] = useState<any>({})

  // 从数据库获取真实的捐赠记录
  const fetchRealDonations = async (): Promise<DonationRecord[]> => {
    try {
      console.log(' 从数据库获取真实捐赠记录...')
      const response = await api.get('/admin/donations')
      console.log('✅ 数据库捐赠记录:', response.data)
      return response.data.donations || []
    } catch (error: any) {
      console.error('❌ 获取数据库捐赠记录失败:', error)
      return []
    }
  }

  // 从合约获取统计数据，从数据库获取捐赠记录
  const fetchDataFromContract = async () => {
    try {
      setLoading(true)
      setError('')
      setDebugInfo({})
      
      console.log('🔍 开始获取数据...')
      
      // 1. 从合约获取统计数据
      const contract = getContract()
      const contractAddress = process.env.NEXT_PUBLIC_FUNDME_PLATFORM_ADDRESS
      
      if (!contractAddress) {
        throw new Error('合约地址未配置：NEXT_PUBLIC_FUNDME_PLATFORM_ADDRESS')
      }
      
      const totalCampaigns = await contract.nextCampaignId()
      const [totalCampaignsStats, totalDonationCount, totalTokenSupply, totalTokenDonations] = await contract.getPlatformStats()
      
      console.log('✅ 合约统计数据:', {
        totalCampaigns: totalCampaigns.toString(),
        totalDonationCount: totalDonationCount.toString(),
        totalTokenSupply: totalTokenSupply.toString(),
        totalTokenDonations: totalTokenDonations.toString()
      })
      
      // 2. 从数据库获取真实的捐赠记录
      const realDonations = await fetchRealDonations()
      
      // 3. 计算活跃项目数
      const campaignCount = Number(totalCampaigns)
      let activeProjectsCount = 0
      
      for (let i = 0; i < campaignCount; i++) {
        try {
          const campaign = await contract.campaigns(i)
          const deadline = new Date(Number(campaign.deadline) * 1000)
          const now = new Date()
          if (deadline > now && !campaign.paused && !campaign.withdrawn) {
            activeProjectsCount++
          }
        } catch (error: any) {
          console.log(`获取活动 ${i} 状态失败:`, error.message)
        }
      }
      
      // 4. 计算总金额
      const totalTokenAmount = parseFloat(ethers.formatEther(totalTokenDonations))
      const totalAmount = totalTokenAmount // 只使用代币捐赠金额
      
      // 5. 格式化真实捐赠记录
      const formattedDonations = realDonations.map((d: DonationRecord) => ({
        _id: d._id,
        campaignId: d.projectId,
        donor: d.donorName,
        donorName: d.donorName,
        project: d.projectTitle,
        projectTitle: d.projectTitle,
        amount: d.amount,
        type: d.type === 'Token' ? 'KNS' : (d.type || 'KNS'),  // 修改这里
        createdAt: new Date(d.createdAt).toLocaleString('zh-CN', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false
        })
      }))
      
      // 6. 更新状态
      setStats({
        totalProjects: campaignCount,
        totalUsers: 0, // 合约中没有用户统计
        totalDonations: realDonations.length,
        totalAmount: totalAmount,
        activeProjects: activeProjectsCount,
        completedProjects: campaignCount - activeProjectsCount,
        recentDonations: formattedDonations.slice(0, 5), // 只显示最近5条
        monthlyStats: []
      })
      
      // 7. 设置调试信息
      setDebugInfo({
        contractAddress,
        totalCampaigns: campaignCount,
        totalDonations: realDonations.length,
        totalAmount: totalAmount,
        activeProjects: activeProjectsCount,
        recentDonationsCount: formattedDonations.slice(0, 5).length,
        dataSource: 'database + contract'
      })
      
      console.log('✅ 数据获取完成:', {
        totalProjects: campaignCount,
        totalDonations: realDonations.length,
        totalAmount: totalAmount,
        activeProjects: activeProjectsCount,
        recentDonations: formattedDonations.slice(0, 5).length
      })
      
    } catch (error: any) {
      console.error('❌ 数据获取失败:', error)
      setError(error.message)
    } finally {
      setLoading(false)
    }
  }

  // 组件挂载时获取数据
  useEffect(() => {
    fetchDataFromContract()
  }, [])

  if (loading) {
    return (
      <div className="space-y-8">
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <p className="text-sm text-blue-800">🔍 正在获取真实数据...</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white rounded-lg shadow-sm p-6 animate-pulse">
              <div className="flex items-center">
                <div className="p-2 bg-gray-200 rounded-lg w-10 h-10"></div>
                <div className="ml-4">
                  <div className="h-4 bg-gray-200 rounded w-20 mb-2"></div>
                  <div className="h-8 bg-gray-200 rounded w-12"></div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-8">
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <h3 className="text-lg font-medium text-red-800 mb-2">❌ 数据获取失败</h3>
          <p className="text-sm text-red-700">{error}</p>
          <button 
            onClick={fetchDataFromContract}
            className="mt-3 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700"
          >
            重试
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-8">

      {/* 统计卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white rounded-lg shadow-sm p-6">
          <div className="flex items-center">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Eye className="h-6 w-6 text-blue-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">总项目数</p>
              <p className="text-2xl font-bold text-gray-900">{stats.totalProjects}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm p-6">
          <div className="flex items-center">
            <div className="p-2 bg-green-100 rounded-lg">
              <Users className="h-6 w-6 text-green-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">活跃项目</p>
              <p className="text-2xl font-bold text-gray-900">{stats.activeProjects}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm p-6">
          <div className="flex items-center">
            <div className="p-2 bg-purple-100 rounded-lg">
              <DollarSign className="h-6 w-6 text-purple-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">总捐赠金额</p>
              <p className="text-2xl font-bold text-gray-900">{stats.totalAmount.toFixed(4)} KNS</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm p-6">
          <div className="flex items-center">
            <div className="p-2 bg-orange-100 rounded-lg">
              <TrendingUp className="h-6 w-6 text-orange-600" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">总捐赠次数</p>
              <p className="text-2xl font-bold text-gray-900">{stats.totalDonations}</p>
            </div>
          </div>
        </div>
      </div>

      {/* 最近捐赠 */}
      <div className="bg-white rounded-lg shadow-sm">
        <div className="px-6 py-4 border-b border-gray-200">
          <h3 className="text-lg font-medium text-gray-900">最近捐赠</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  捐赠者
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  项目
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  金额
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  时间
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {stats.recentDonations.length > 0 ? (
                stats.recentDonations.map((donation, index) => (
                  <tr key={donation._id || `donation_${index}`}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {donation.donorName || donation.donor || 'Unknown'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {donation.projectTitle || donation.project || 'Unknown Project'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {donation.amount.toFixed(4)} KNS
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {donation.createdAt}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="px-6 py-4 text-center text-sm text-gray-500">
                    暂无捐赠记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}


