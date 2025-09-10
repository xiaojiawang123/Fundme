'use client'

import { useState } from 'react'
import { Users, Eye, EyeOff, Shield, Coins } from 'lucide-react'

interface Donation {
  _id: string
  donor: {
    _id: string
    name: string
    email: string
  }
  amount: number
  type?: string
  createdAt: string
}

interface DonorListProps {
  donations: Donation[]
  totalDonors: number
}

// 将用户ID中间几位替换为星号
function maskDonorId(donorId: string): string {
  if (!donorId || donorId.length < 8) {
    return donorId // 如果ID太短，直接返回
  }
  
  const start = donorId.substring(0, 4) // 前4位
  const end = donorId.substring(donorId.length - 4) // 后4位
  const middle = '*'.repeat(Math.max(4, donorId.length - 8)) // 中间用星号替换
  
  return `${start}${middle}${end}`
}

export default function DonorList({ donations, totalDonors }: DonorListProps) {
  const [showDetails, setShowDetails] = useState(false)

  return (
    <div className="bg-white rounded-lg shadow-sm">
      {/* 头部 */}
      <div className="px-6 py-4 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <Users className="h-5 w-5 text-blue-600 mr-2" />
            <h3 className="text-lg font-medium text-gray-900">捐赠记录</h3>
            <span className="ml-2 px-2 py-1 bg-blue-100 text-blue-800 text-sm rounded-full">
              {totalDonors} 人
            </span>
          </div>
          
          <div className="flex items-center space-x-2">
            <Shield className="h-4 w-4 text-gray-400" />
            <span className="text-sm text-gray-500">隐私保护</span>
            <button
              onClick={() => setShowDetails(!showDetails)}
              className="flex items-center text-sm text-blue-600 hover:text-blue-700 transition-colors"
            >
              {showDetails ? (
                <>
                  <EyeOff className="h-4 w-4 mr-1" />
                  隐藏详情
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4 mr-1" />
                  查看详情
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* 捐赠列表 */}
      <div className="max-h-96 overflow-y-auto">
        {donations.length === 0 ? (
          <div className="px-6 py-8 text-center">
            <Coins className="h-12 w-12 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500">暂无捐赠记录</p>
            <p className="text-sm text-gray-400 mt-1">成为第一个支持者吧！</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {donations.map((donation, index) => (
              <div key={donation._id} className="px-6 py-4 hover:bg-gray-50 transition-colors">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    {/* 捐赠者头像 - 使用ID的第一个字符 */}
                    <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white font-semibold text-sm">
                      {donation.donor._id.charAt(0).toUpperCase()}
                    </div>
                    
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-medium text-gray-900 font-mono text-sm">
                          {maskDonorId(donation.donor._id)}
                        </span>
                        <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full">
                          KNS
                        </span>
                      </div>
                      
                      {showDetails && (
                        <div className="text-sm text-gray-500 mt-1">
                          {new Date(donation.createdAt).toLocaleString('zh-CN', {
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                  
                  <div className="text-right">
                    <div className="font-semibold text-gray-900">
                      {donation.amount.toLocaleString()} KNS
                    </div>
                    {showDetails && (
                      <div className="text-sm text-gray-500">
                        #{index + 1}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 底部信息 */}
      {donations.length > 0 && (
        <div className="px-6 py-3 bg-gray-50 border-t border-gray-200">
          <div className="flex items-center justify-between text-sm text-gray-600">
            <div className="flex items-center">
              <Shield className="h-4 w-4 mr-1" />
              <span>所有捐赠者身份已匿名化处理</span>
            </div>
            <div>
              总计: {donations.reduce((sum, d) => sum + d.amount, 0).toLocaleString()} KNS
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
