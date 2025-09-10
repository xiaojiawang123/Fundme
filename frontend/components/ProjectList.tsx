'use client'

import { useState, useEffect } from 'react'
import { Search, Grid, List, Heart, Users, DollarSign, Calendar, MapPin, ArrowRight, Eye, Trash2, Coins } from 'lucide-react'
import { api } from '@/lib/api'
import toast from 'react-hot-toast'
import Link from 'next/link'
import DonationModal from '@/components/DonationModal'
import { useAuth } from '@/contexts/AuthContext'

interface Project {
  id: string
  title: string
  description: string
  image: string
  targetAmount: number
  currentAmount: number
  donors: number
  endDate: string
  organizer: string
  creator: string
  createdAt: string
}

export default function ProjectList() {
  const { user } = useAuth()
  const [projects, setProjects] = useState<Project[]>([])
  const [filteredProjects, setFilteredProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [sortBy, setSortBy] = useState('newest')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [showExpired, setShowExpired] = useState(false) // 是否显示已结束的项目

  const sortOptions = [
    { value: 'newest', label: '最新创建' },
    { value: 'oldest', label: '最早创建' },
    { value: 'ending-soon', label: '即将结束' },
    { value: 'most-funded', label: '筹款最多' },
    { value: 'most-donors', label: '捐赠者最多' }
  ]

  useEffect(() => {
    fetchProjects()
  }, [])

  useEffect(() => {
    filterAndSortProjects()
  }, [projects, searchTerm, sortBy, showExpired])

  const fetchProjects = async () => {
    try {
      setLoading(true)
      const response = await api.get('/projects')
      const projectData = response.data.projects || response.data || []
      
      // 处理项目数据，添加日期验证
      const processedProjects = projectData.map((project: any) => {
        // 修复组织者信息获取
        let organizerName = '未知组织者'
        if (project.creator) {
          if (typeof project.creator === 'object' && project.creator.name) {
            organizerName = project.creator.name
          } else if (typeof project.creator === 'string') {
            organizerName = project.creator
          }
        }

        // 修复日期格式
        let endDate = project.deadline
        if (endDate) {
          try {
            const date = new Date(endDate)
            if (isNaN(date.getTime())) {
              endDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
            } else {
              endDate = date.toISOString()
            }
          } catch (error) {
            console.warn('日期格式错误:', endDate)
            endDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
          }
        } else {
          endDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
        }

        return {
          id: project._id || project.id,
          title: project.title,
          description: project.description,
          image: project.imageUrl || '/default-project-image.jpg',
          targetAmount: project.targetAmount,
          currentAmount: project.currentAmount || 0,
          donors: project.donors || 0,
          endDate: endDate,
          organizer: organizerName,
          creator: project.creator?._id || project.creator,
          createdAt: project.createdAt || new Date().toISOString(),
        }
      })

      setProjects(processedProjects)
    } catch (error) {
      console.error('获取项目列表失败:', error)
      toast.error('获取项目列表失败')
      setProjects([])
    } finally {
      setLoading(false)
    }
  }

  // 移除 deleteExpiredProjects 函数，因为管理员页面已经有了

  const filterAndSortProjects = () => {
    if (!Array.isArray(projects)) {
      setFilteredProjects([])
      return
    }

    let filtered = projects.filter(project => {
      const matchesSearch = project.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           project.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           project.organizer.toLowerCase().includes(searchTerm.toLowerCase())
      
      // 根据是否显示已结束项目进行过滤
      if (showExpired) {
        // 当显示已结束项目时，只显示已结束的项目
        const endDate = new Date(project.endDate)
        const isExpired = endDate < new Date()
        return matchesSearch && isExpired
      } else {
        // 当不显示已结束项目时，只显示未结束的项目
        const endDate = new Date(project.endDate)
        const isExpired = endDate < new Date()
        return matchesSearch && !isExpired
      }
    })

    switch (sortBy) {
      case 'newest':
        filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        break
      case 'oldest':
        filtered.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
        break
      case 'ending-soon':
        filtered.sort((a, b) => new Date(a.endDate).getTime() - new Date(b.endDate).getTime())
        break
      case 'most-funded':
        filtered.sort((a, b) => b.currentAmount - a.currentAmount)
        break
      case 'most-donors':
        filtered.sort((a, b) => b.donors - a.donors)
        break
    }

    setFilteredProjects(filtered)
  }

  // 获取已结束项目的数量
  const expiredProjectsCount = projects.filter(project => {
    const endDate = new Date(project.endDate)
    return endDate < new Date()
  }).length

  return (
    <div className="container mx-auto px-4 py-8">
      {/* 页面标题 */}
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">
          爱心捐赠项目
        </h1>
        <p className="text-xl text-gray-600 max-w-2xl mx-auto">
          发现并支持有意义的募捐项目，让每一份爱心都能传递温暖
        </p>
      </div>

      {/* 搜索和筛选区域 */}
      <div className="bg-white rounded-2xl shadow-lg p-6 mb-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* 搜索框 */}
          <div className="lg:col-span-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
              <input
                type="text"
                placeholder="搜索项目名称、描述或组织者..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
              />
            </div>
          </div>

          {/* 排序 */}
          <div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
            >
              {sortOptions.map(option => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 视图切换和统计信息 */}
        <div className="flex items-center justify-between mt-6 pt-6 border-t border-gray-100">
          <div className="flex items-center space-x-4">
            <span className="text-gray-600">
              找到 <span className="font-semibold text-blue-600">{filteredProjects.length}</span> 个项目
            </span>
            
            {/* 显示已结束项目开关 */}
            <label className="flex items-center space-x-2">
              <input
                type="checkbox"
                checked={showExpired}
                onChange={(e) => setShowExpired(e.target.checked)}
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm text-gray-600">显示已结束项目</span>
            </label>

            {/* 已结束项目统计 */}
            {expiredProjectsCount > 0 && (
              <span className="px-2 py-1 bg-red-100 text-red-700 text-sm rounded-full">
                已结束: {expiredProjectsCount}
              </span>
            )}
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-2 rounded-lg transition-all ${
                viewMode === 'grid' 
                  ? 'bg-blue-100 text-blue-600' 
                  : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              <Grid className="h-5 w-5" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-2 rounded-lg transition-all ${
                viewMode === 'list' 
                  ? 'bg-blue-100 text-blue-600' 
                  : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              <List className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {/* 项目列表 */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="text-center">
            <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-gray-600">正在加载项目列表...</p>
          </div>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="text-center py-16">
          <Heart className="h-16 w-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-900 mb-2">暂无项目</h3>
          <p className="text-gray-600 mb-6">
            {searchTerm 
              ? '没有找到匹配的项目，请尝试调整搜索条件'
              : showExpired 
                ? '没有已结束的项目'
                : '目前还没有捐赠项目，快来创建第一个项目吧！'
            }
          </p>
        </div>
      ) : (
        <div className={viewMode === 'grid' 
          ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6' 
          : 'space-y-6'
        }>
          {filteredProjects.map(project => (
            <ProjectCard 
              key={project.id} 
              project={project} 
              viewMode={viewMode}
              onDelete={() => {}} // 移除 onDelete 回调
            />
          ))}
        </div>
      )}
    </div>
  )
}

// 项目卡片组件
function ProjectCard({ 
  project, 
  viewMode, 
  onDelete 
}: { 
  project: Project; 
  viewMode: 'grid' | 'list';
  onDelete: () => void;
}) {
  const { user } = useAuth()
  const [imageLoaded, setImageLoaded] = useState(false)
  const [imageError, setImageError] = useState(false)
  
  const progress = (project.currentAmount / project.targetAmount) * 100
  const daysLeft = Math.ceil((new Date(project.endDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))
  const isExpired = daysLeft <= 0

  const handleImageLoad = () => setImageLoaded(true)
  const handleImageError = () => setImageError(true)

  // 移除删除功能，因为普通用户不应该删除项目

  if (viewMode === 'list') {
    return (
      <div className={`bg-white rounded-2xl shadow-lg hover:shadow-xl transition-all duration-300 overflow-hidden ${
        isExpired ? 'border-2 border-red-200 bg-red-50' : ''
      }`}>
        <div className="flex flex-col lg:flex-row">
          {/* 图片区域 */}
          <div className="lg:w-1/3 relative">
            <div className="aspect-video lg:aspect-square relative overflow-hidden">
              {!imageError ? (
                <img
                  src={project.image}
                  alt={project.title}
                  className={`w-full h-full object-cover transition-opacity duration-300 ${
                    imageLoaded ? 'opacity-100' : 'opacity-0'
                  } ${isExpired ? 'grayscale' : ''}`}
                  onLoad={handleImageLoad}
                  onError={handleImageError}
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-blue-100 to-purple-100 flex items-center justify-center">
                  <Heart className="h-12 w-12 text-gray-400" />
                </div>
              )}
              {!imageLoaded && !imageError && (
                <div className="absolute inset-0 bg-gray-200 animate-pulse" />
              )}
              
              {/* 已结束标签 */}
              {isExpired && (
                <div className="absolute top-2 left-2">
                  <span className="px-2 py-1 bg-red-500 text-white text-xs rounded-full">
                    已结束
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* 内容区域 */}
          <div className="lg:w-2/3 p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between mb-3">
                <h3 className="text-xl font-bold text-gray-900 line-clamp-2">
                  {project.title}
                </h3>
                <div className="flex items-center space-x-2">
                  {/* 移除删除按钮，只保留查看详情 */}
                  <Link
                    href={`/projects/${project.id}`}
                    className="flex items-center text-blue-600 hover:text-blue-700 transition-colors"
                  >
                    <Eye className="h-4 w-4 mr-1" />
                    查看详情
                  </Link>
                </div>
              </div>

              <p className="text-gray-600 mb-4 line-clamp-2">
                {project.description}
              </p>

              {/* 进度条 */}
              <div className="mb-4">
                <div className="flex justify-between text-sm text-gray-600 mb-2">
                  <span>已筹集 {project.currentAmount.toLocaleString()} KNS</span>
                  <span>目标 {project.targetAmount.toLocaleString()} KNS</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all duration-300 ${
                      isExpired ? 'bg-gray-400' : 'bg-gradient-to-r from-blue-500 to-purple-500'
                    }`}
                    style={{ width: `${Math.min(progress, 100)}%` }}
                  />
                </div>
                <div className="text-sm text-gray-500 mt-1">
                  {progress.toFixed(1)}% 完成
                </div>
              </div>

              {/* 统计信息 */}
              <div className="grid grid-cols-3 gap-4 mb-4">
                <div className="text-center">
                  <Users className="h-5 w-5 text-gray-400 mx-auto mb-1" />
                  <div className="text-sm text-gray-600">捐赠者</div>
                  <div className="font-semibold text-gray-900">{project.donors}</div>
                </div>
                <div className="text-center">
                  <Calendar className="h-5 w-5 text-gray-400 mx-auto mb-1" />
                  <div className="text-sm text-gray-600">剩余天数</div>
                  <div className={`font-semibold ${isExpired ? 'text-red-600' : daysLeft <= 7 ? 'text-orange-600' : 'text-gray-900'}`}>
                    {isExpired ? '已结束' : daysLeft}
                  </div>
                </div>
                <div className="text-center">
                  <MapPin className="h-5 w-5 text-gray-400 mx-auto mb-1" />
                  <div className="text-sm text-gray-600">组织者</div>
                  <div className="font-semibold text-gray-900 truncate">{project.organizer}</div>
                </div>
              </div>
            </div>

            {/* 操作按钮 */}
            <div className="flex items-center justify-between pt-4 border-t border-gray-100">
              <div className="text-sm text-gray-500">
                创建于 {new Date(project.createdAt).toLocaleDateString()}
              </div>
              {!isExpired ? (
                <Link
                  href={`/projects/${project.id}`}
                  className="bg-gradient-to-r from-blue-600 to-purple-600 text-white px-6 py-2 rounded-xl hover:from-blue-700 hover:to-purple-700 transition-all duration-300 flex items-center"
                >
                  <DollarSign className="h-4 w-4 mr-2" />
                  立即捐赠
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Link>
              ) : (
                <span className="text-red-600 font-medium">项目已结束</span>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  // 网格视图
  return (
    <div className={`bg-white rounded-2xl shadow-lg hover:shadow-xl transition-all duration-300 overflow-hidden group ${
      isExpired ? 'border-2 border-red-200 bg-red-50' : ''
    }`}>
      {/* 图片区域 */}
      <div className="relative aspect-video overflow-hidden">
        {!imageError ? (
          <img
            src={project.image}
            alt={project.title}
            className={`w-full h-full object-cover transition-all duration-300 group-hover:scale-105 ${
              imageLoaded ? 'opacity-100' : 'opacity-0'
            } ${isExpired ? 'grayscale' : ''}`}
            onLoad={handleImageLoad}
            onError={handleImageError}
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-blue-100 to-purple-100 flex items-center justify-center">
            <Heart className="h-12 w-12 text-gray-400" />
          </div>
        )}
        {!imageLoaded && !imageError && (
          <div className="absolute inset-0 bg-gray-200 animate-pulse" />
        )}

        {/* 已结束标签 */}
        {isExpired && (
          <div className="absolute top-2 left-2">
            <span className="px-2 py-1 bg-red-500 text-white text-xs rounded-full">
              已结束
            </span>
          </div>
        )}

        {/* 移除删除按钮，只保留已结束标签 */}
        {isExpired && (
          <div className="absolute top-2 right-2">
            <button
              onClick={() => {}} // 移除删除功能
              className="p-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
              title="删除项目"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* 悬停遮罩 */}
        <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-20 transition-all duration-300 flex items-center justify-center">
          <Link
            href={`/projects/${project.id}`}
            className="opacity-0 group-hover:opacity-100 transition-all duration-300 bg-white text-gray-900 px-4 py-2 rounded-lg font-medium hover:bg-gray-100"
          >
            查看详情
          </Link>
        </div>
      </div>

      {/* 内容区域 */}
      <div className="p-6">
        <h3 className="text-lg font-bold text-gray-900 mb-2 line-clamp-2 group-hover:text-blue-600 transition-colors">
          {project.title}
        </h3>

        <p className="text-gray-600 text-sm mb-4 line-clamp-2">
          {project.description}
        </p>

        {/* 进度条 */}
        <div className="mb-4">
          <div className="flex justify-between text-sm text-gray-600 mb-2">
            <span>已筹集  {project.currentAmount.toLocaleString()} KNS</span>
            <span>目标  {project.targetAmount.toLocaleString()} KNS</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className={`h-2 rounded-full transition-all duration-300 ${
                isExpired ? 'bg-gray-400' : 'bg-gradient-to-r from-blue-500 to-purple-500'
              }`}
              style={{ width: `${Math.min(progress, 100)}%` }}
            />
          </div>
          <div className="text-sm text-gray-500 mt-1">
            {progress.toFixed(1)}% 完成
          </div>
        </div>

        {/* 统计信息 */}
        <div className="grid grid-cols-3 gap-4 mb-4">
          <div className="text-center">
            <Users className="h-4 w-4 text-gray-400 mx-auto mb-1" />
            <div className="text-xs text-gray-600">捐赠者</div>
            <div className="font-semibold text-sm text-gray-900">{project.donors}</div>
          </div>
          <div className="text-center">
            <Calendar className="h-4 w-4 text-gray-400 mx-auto mb-1" />
            <div className="text-xs text-gray-600">剩余天数</div>
            <div className={`font-semibold text-sm ${isExpired ? 'text-red-600' : daysLeft <= 7 ? 'text-orange-600' : 'text-gray-900'}`}>
              {isExpired ? '已结束' : daysLeft}
            </div>
          </div>
          <div className="text-center">
            <MapPin className="h-4 w-4 text-gray-400 mx-auto mb-1" />
            <div className="text-xs text-gray-600">组织者</div>
            <div className="font-semibold text-sm text-gray-900 truncate">{project.organizer}</div>
          </div>
        </div>

        {/* 操作按钮 */}
        {!isExpired ? (
          <Link
            href={`/projects/${project.id}`}
            className="w-full bg-gradient-to-r from-blue-600 to-purple-600 text-white py-3 rounded-xl hover:from-blue-700 hover:to-purple-700 transition-all duration-300 flex items-center justify-center font-medium"
          >
            <DollarSign className="h-4 w-4 mr-2" />
            立即捐赠
          </Link>
        ) : (
          <div className="w-full bg-gray-300 text-gray-600 py-3 rounded-xl flex items-center justify-center font-medium cursor-not-allowed">
            项目已结束
          </div>
        )}
      </div>
    </div>
  )
}
