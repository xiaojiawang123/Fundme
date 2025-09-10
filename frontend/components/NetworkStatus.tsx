'use client'

import { useState, useEffect } from 'react'
import { getCurrentNetwork, checkNetwork } from '@/lib/web3'
import { AlertCircle, CheckCircle } from 'lucide-react'

export default function NetworkStatus() {
  const [networkInfo, setNetworkInfo] = useState<{
    name: string
    chainId: number
    isCorrect: boolean
  } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const checkNetworkStatus = async () => {
      try {
        const network = await getCurrentNetwork()
        const isCorrect = await checkNetwork()
        
        setNetworkInfo({
          name: network.name || 'Unknown',
          chainId: Number(network.chainId),
          isCorrect
        })
      } catch (error) {
        console.error('检查网络状态失败:', error)
        setNetworkInfo(null)
      } finally {
        setLoading(false)
      }
    }

    checkNetworkStatus()

    // 监听网络变化
    if (window.ethereum) {
      window.ethereum.on('chainChanged', checkNetworkStatus)
      window.ethereum.on('accountsChanged', checkNetworkStatus)
    }

    return () => {
      if (window.ethereum) {
        window.ethereum.removeListener('chainChanged', checkNetworkStatus)
        window.ethereum.removeListener('accountsChanged', checkNetworkStatus)
      }
    }
  }, [])

  if (loading) {
    return (
      <div className="flex items-center space-x-2 text-sm text-gray-500">
        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-500"></div>
        <span>检查网络状态...</span>
      </div>
    )
  }

  if (!networkInfo) {
    return (
      <div className="flex items-center space-x-2 text-sm text-red-500">
        <AlertCircle className="h-4 w-4" />
        <span>无法连接到网络</span>
      </div>
    )
  }

  return (
    <div className={`flex items-center space-x-2 text-sm ${
      networkInfo.isCorrect ? 'text-green-600' : 'text-red-500'
    }`}>
      {networkInfo.isCorrect ? (
        <CheckCircle className="h-4 w-4" />
      ) : (
        <AlertCircle className="h-4 w-4" />
      )}
      <span>
        {networkInfo.isCorrect ? 'Sepolia' : networkInfo.name} 
        (Chain ID: {networkInfo.chainId})
      </span>
    </div>
  )
}
