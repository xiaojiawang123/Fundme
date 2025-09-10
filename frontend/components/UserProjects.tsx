'use client'

import { useState, useEffect } from 'react'
import { 
  Clock, 
  CheckCircle, 
  XCircle, 
  Eye, 
  Edit, 
  Trash2, 
  AlertTriangle,
  RefreshCw,
  Calendar,
  DollarSign,
  User,
  Image
} from 'lucide-react'
import { api } from '@/lib/api'
import toast from 'react-hot-toast'
import { useAuth } from '@/contexts/AuthContext'
import './UserProjects.css'

interface Project {
  _id: string
  title: string
  description: string
  targetAmount: number
  currentAmount: number
  category: string
  imageUrl?: string
  deadline: string
  status: 'active' | 'completed' | 'cancelled' | 'pending'
  approvalStatus: 'pending' | 'approved' | 'rejected'
  approvalNote?: string
  approvedBy?: {
    _id: string
    name: string
    email: string
  }
  approvedAt?: string
  createdAt: string
  updatedAt: string
}

export default function UserProjects() {
  const { user } = useAuth()
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)
  const [showModal, setShowModal] = useState(false)

  useEffect(() => {
    fetchUserProjects()
  }, [])

  const fetchUserProjects = async () => {
    try {
      setLoading(true)
      const response = await api.get('/user/projects')
      setProjects(response.data)
    } catch (error) {
      console.error('获取用户项目失败:', error)
      toast.error('获取项目列表失败')
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteProject = async (projectId: string) => {
    if (!confirm('确定要删除这个项目吗？此操作不可撤销。')) {
      return
    }

    try {
      await api.delete(`/projects/${projectId}`)
      toast.success('项目删除成功')
      fetchUserProjects()
    } catch (error) {
      console.error('删除项目失败:', error)
      toast.error('删除项目失败')
    }
  }

  const openProjectModal = (project: Project) => {
    setSelectedProject(project)
    setShowModal(true)
  }

  const getStatusBadge = (status: string, approvalStatus: string, deadline?: string) => {
    // 通用状态渲染函数
    const renderStatus = (icon: React.ReactNode, text: string, className: string) => (
      <span className={className}>
        {icon}
        {text}
      </span>
    )

    // 添加调试信息
    const isExpired = deadline ? new Date(deadline) < new Date() : false
    console.log('状态检查:', {
      status,
      approvalStatus,
      deadline,
      isExpired,
      currentTime: new Date().toISOString(),
      deadlineTime: deadline ? new Date(deadline).toISOString() : 'N/A'
    })

    if (approvalStatus === 'pending') {
      return renderStatus(<Clock className="status-icon" />, '待审批', 'status-badge pending')
    } else if (approvalStatus === 'rejected') {
      return renderStatus(<XCircle className="status-icon" />, '已拒绝', 'status-badge rejected')
    } else if (approvalStatus === 'approved') {
      // 检查项目是否已过期
      if (isExpired) {
        // 项目已过期，根据当前状态显示
        if (status === 'active') {
          return renderStatus(<XCircle className="status-icon" />, '已过期', 'status-badge expired')
        } else if (status === 'completed') {
          return renderStatus(<CheckCircle className="status-icon" />, '已完成', 'status-badge completed')
        } else if (status === 'cancelled') {
          return renderStatus(<XCircle className="status-icon" />, '已取消', 'status-badge cancelled')
        } else {
          // 其他状态但已过期
          return renderStatus(<XCircle className="status-icon" />, '已过期', 'status-badge expired')
        }
      } else {
        // 项目未过期，根据状态显示
        if (status === 'active') {
          return renderStatus(<CheckCircle className="status-icon" />, '进行中', 'status-badge active')
        } else if (status === 'completed') {
          return renderStatus(<CheckCircle className="status-icon" />, '已完成', 'status-badge completed')
        } else if (status === 'cancelled') {
          return renderStatus(<XCircle className="status-icon" />, '已取消', 'status-badge cancelled')
        } else {
          return renderStatus(<AlertTriangle className="status-icon" />, '未知状态', 'status-badge unknown')
        }
      }
    }
    
    // 如果 approvalStatus 不是 pending、rejected 或 approved
    return renderStatus(<AlertTriangle className="status-icon" />, '未知状态', 'status-badge unknown')
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  const formatCurrency = (amount: number) => {
    // 如果金额为0，显示 0.00
    if (amount === 0) {
      return `0.00 KNS`
    }
    // 如果金额小于0.01，显示4位小数
    else if (amount < 0.01) {
      return `${amount.toFixed(4)} KNS`
    }
    // 其他情况显示2位小数
    else {
      return `${amount.toFixed(2)} KNS`
    }
  }

  const getDefaultImage = () => {
    return 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjE1MCIgdmlld0JveD0iMCAwIDIwMCAxNTAiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CjxyZWN0IHdpZHRoPSIyMDAiIGhlaWdodD0iMTUwIiBmaWxsPSIjRjNGNEY2Ii8+CjxwYXRoIGQ9Ik0xMDAgNzVDMTA4LjI4NCA3NSA5NSA4My4yODQgOTUgOTJDMTA1IDk5LjI4NCA5MS43MTYgMTA3IDgzIDEwN0M3NC4yODQgMTA3IDY1IDEwNyA2NSAxMDdDNjUgMTA3IDY1IDk5LjI4NCA2NSA5MkM2NSA4My4yODQgNzEuNzE2IDc1IDgwIDc1SDEwMFoiIGZpbGw9IiM5Q0EzQUYiLz4KPHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHZpZXdCb3g9IjAgMCA0MCA0MCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHBhdGggZD0iTTIwIDIwQzIyLjIwOTEgMjAgMjQgMTguMjA5MSAyNCAxNkMyNCAxMy43OTA5IDIyLjIwOTEgMTIgMjAgMTJIMTZDMzMuNzkwOSAxMiAxMiAxMy43OTA5IDEyIDE2QzEyIDE4LjIwOTEgMTMuNzkwOSAyMCAxNiAyMEgyMFoiIGZpbGw9IiM5Q0EzQUYiLz4KPC9zdmc+Cjwvc3ZnPgo='
  }

  if (loading) {
    return (
      <div className="user-projects-container">
        <div className="loading-container">
          <div className="loading-spinner"></div>
          <p className="loading-text">正在加载您的项目...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="user-projects-container">
      <div className="user-projects-header">
        <div className="header-content">
          <h1 className="header-title">我的项目</h1>
          <p className="header-subtitle">管理您创建的募捐项目</p>
        </div>
        <div className="header-actions">
          <button
            onClick={fetchUserProjects}
            className="refresh-btn"
          >
            <RefreshCw className="refresh-icon" />
            刷新
          </button>
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="empty-state">
          <AlertTriangle className="empty-icon" />
          <h3 className="empty-title">暂无项目</h3>
          <p className="empty-description">
            您还没有创建任何募捐项目，点击下方按钮开始创建您的第一个项目。
          </p>
          <button
            onClick={() => window.location.href = '/profile#create'}
            className="create-btn"
          >
            创建项目
          </button>
        </div>
      ) : (
        <div className="projects-grid">
          {projects.map((project) => (
            <div key={project._id} className="project-card">
              {/* 项目图片 */}
              <div className="project-image-container">
                <img
                  src={project.imageUrl || getDefaultImage()}
                  alt={project.title}
                  className="project-image"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement
                    target.src = getDefaultImage()
                  }}
                />
              </div>

              <div className="project-header">
                <h3 className="project-title">{project.title}</h3>
                {getStatusBadge(project.status, project.approvalStatus, project.deadline)}
              </div>
              
              <div className="project-content">
                <p className="project-description">
                  {project.description.length > 100 
                    ? `${project.description.substring(0, 100)}...` 
                    : project.description
                  }
                </p>
                
                <div className="project-details">
                  <div className="detail-item">
                    <DollarSign className="detail-icon" />
                    <span>目标: {formatCurrency(project.targetAmount)}</span>
                  </div>
                  
                  <div className="detail-item">
                    <DollarSign className="detail-icon" />
                    <span>已筹: {formatCurrency(project.currentAmount)}</span>
                  </div>
                  
                  <div className="detail-item">
                    <Calendar className="detail-icon" />
                    <span>截止: {formatDate(project.deadline)}</span>
                  </div>
                  
                  <div className="detail-item">
                    <Clock className="detail-icon" />
                    <span>创建: {formatDate(project.createdAt)}</span>
                  </div>
                </div>

                {project.approvalStatus === 'rejected' && project.approvalNote && (
                  <div className="rejection-note">
                    <AlertTriangle className="rejection-icon" />
                    <div className="rejection-content">
                      <strong>拒绝原因:</strong>
                      <p>{project.approvalNote}</p>
                    </div>
                  </div>
                )}

                {project.approvalStatus === 'approved' && project.approvedBy && (
                  <div className="approval-info">
                    <CheckCircle className="approval-icon" />
                    <div className="approval-content">
                      <strong>审批通过</strong>
                      <p>审批人: {project.approvedBy.name}</p>
                      <p>审批时间: {formatDate(project.approvedAt || '')}</p>
                    </div>
                  </div>
                )}
              </div>
              
              <div className="project-actions">
                <button
                  onClick={() => openProjectModal(project)}
                  className="action-btn view"
                >
                  <Eye className="action-icon" />
                  查看详情
                </button>
                
                {project.approvalStatus === 'pending' && (
                  <button
                    onClick={() => handleDeleteProject(project._id)}
                    className="action-btn delete"
                  >
                    <Trash2 className="action-icon" />
                    删除
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 项目详情模态框 */}
      {showModal && selectedProject && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">项目详情</h3>
              <button
                onClick={() => setShowModal(false)}
                className="modal-close"
              >
                ×
              </button>
            </div>
            
            <div className="modal-body">
              {/* 模态框中的项目图片 */}
              <div className="modal-project-image-container">
                <img
                  src={selectedProject.imageUrl || getDefaultImage()}
                  alt={selectedProject.title}
                  className="modal-project-image"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement
                    target.src = getDefaultImage()
                  }}
                />
              </div>

              <div className="project-details">
                <h4 className="detail-title">{selectedProject.title}</h4>
                <p className="detail-description">{selectedProject.description}</p>
                
                <div className="detail-grid">
                  <div className="detail-row">
                    <label>项目状态:</label>
                    <span>{getStatusBadge(selectedProject.status, selectedProject.approvalStatus, selectedProject.deadline)}</span>
                  </div>
                  
                  <div className="detail-row">
                    <label>目标金额:</label>
                    <span>{formatCurrency(selectedProject.targetAmount)}</span>
                  </div>
                  
                  <div className="detail-row">
                    <label>已筹金额:</label>
                    <span>{formatCurrency(selectedProject.currentAmount)}</span>
                  </div>
                  
                  <div className="detail-row">
                    <label>项目类别:</label>
                    <span>{selectedProject.category}</span>
                  </div>
                  
                  <div className="detail-row">
                    <label>截止日期:</label>
                    <span>{formatDate(selectedProject.deadline)}</span>
                  </div>
                  
                  <div className="detail-row">
                    <label>创建时间:</label>
                    <span>{formatDate(selectedProject.createdAt)}</span>
                  </div>
                  
                  {selectedProject.approvalStatus === 'rejected' && selectedProject.approvalNote && (
                    <div className="detail-row rejection">
                      <label>拒绝原因:</label>
                      <span>{selectedProject.approvalNote}</span>
                    </div>
                  )}
                  
                  {selectedProject.approvalStatus === 'approved' && selectedProject.approvedBy && (
                    <>
                      <div className="detail-row">
                        <label>审批人:</label>
                        <span>{selectedProject.approvedBy.name}</span>
                      </div>
                      <div className="detail-row">
                        <label>审批时间:</label>
                        <span>{formatDate(selectedProject.approvedAt || '')}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
            
            <div className="modal-footer">
              <button
                onClick={() => setShowModal(false)}
                className="modal-btn"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
