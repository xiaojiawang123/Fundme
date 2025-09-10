'use client'

import { useState, useEffect } from 'react'
import { 
  Users, 
  DollarSign, 
  BarChart3, 
  Settings, 
  Eye, 
  Edit, 
  Trash2, 
  Plus,
  Calendar,
  TrendingUp,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Filter,
  Search,
  Download,
  RefreshCw,
  Shield,
  Activity,
  Loader2,
  Award,
  Star,
  Crown,
  Zap
} from 'lucide-react'
import { api } from '@/lib/api'
import toast from 'react-hot-toast'
import AdminNavbar from './AdminNavbar'
import Dashboard from './Dashboard'
import ProjectManagement from './ProjectManagement'
import ProjectApproval from './ProjectApproval'
import UserManagement from './UserManagement'
import DonationRecords from './DonationRecords'
import SystemSettings from './SystemSettings'
import CertificateManagement from './CertificateManagement'
import './admin.css'

// 统一的类型定义
interface Project {
  _id: string
  title: string
  description: string
  targetAmount: number
  currentAmount: number
  donors: number
  deadline: string
  status: 'active' | 'completed' | 'expired' | 'paused' | 'pending'
  approvalStatus: 'pending' | 'approved' | 'rejected'
  approvalNote?: string
  approvedBy?: {
    _id: string
    name: string
    email: string
  }
  approvedAt?: string
  creator: {
    _id: string
    name: string
    email: string
  }
  createdAt: string
  imageUrl?: string
  category?: string
  blockchainData?: {
    campaignId: string;
    nftFrameworkCID: string;
    durationInDays: number;
    creatorWalletAddress: string;
  };
}

interface User {
  _id: string
  name: string
  email: string
  role: 'user' | 'admin'
  totalDonations: number
  donationCount: number
  projectsCount: number
  createdAt: string
  lastLogin?: string
  isActive: boolean
  status: 'active' | 'suspended'
}

interface Donation {
  _id: string
  projectId: string
  projectTitle: string
  donorId: string
  donorName: string
  amount: number
  createdAt: string
}

interface DashboardStats {
  totalProjects: number
  totalUsers: number
  totalDonations: number
  totalAmount: number
  activeProjects: number
  completedProjects: number
  recentDonations: Donation[]
  monthlyStats: {
    month: string
    projects: number
    donations: number
    amount: number
  }[]
}

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'projects' | 'approvals' | 'users' | 'donations' | 'settings' | 'certificates'>('dashboard')
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [pendingProjects, setPendingProjects] = useState<Project[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [donations, setDonations] = useState<Donation[]>([])
  const [generatingBlockchainData, setGeneratingBlockchainData] = useState<string | null>(null);
  const [batchGenerating, setBatchGenerating] = useState(false);

  useEffect(() => {
    fetchDashboardData()
  }, [])

  const fetchDashboardData = async () => {
    try {
      setLoading(true)
      
      // 获取仪表板统计数据
      const statsResponse = await api.get('/admin/dashboard')
      
      if (statsResponse.data.isDemoData) {
        console.warn('⚠️  仪表盘使用模拟数据:', statsResponse.data.message)
      }
      
      setStats(statsResponse.data)
      
      // 获取项目列表
      const projectsResponse = await api.get('/admin/projects')
      setProjects(projectsResponse.data.projects || [])
      
      // 获取待审批项目列表
      const pendingResponse = await api.get('/admin/pending-projects')
      setPendingProjects(pendingResponse.data.projects || [])
      
      // 获取用户列表
      const usersResponse = await api.get('/admin/users')
      setUsers(usersResponse.data.users || [])
      
      // 获取捐赠记录
      console.log('正在获取捐赠记录...')
      const donationsResponse = await api.get('/admin/donations')
      console.log('捐赠记录响应:', donationsResponse.data)
      
      if (donationsResponse.data.isDemoData) {
        console.warn('⚠️  当前使用模拟数据:', donationsResponse.data.message)
      }
      
      setDonations(donationsResponse.data.donations || [])
      
    } catch (error) {
      console.error('获取管理员数据失败:', error)
      toast.error('获取数据失败')
    } finally {
      setLoading(false)
    }
  }

  const handleProjectAction = async (projectId: string, action: 'pause' | 'resume' | 'delete') => {
    try {
      if (action === 'delete') {
        if (!confirm('确定要删除这个项目吗？此操作不可撤销。')) return
      }
      
      await api.post(`/admin/projects/${projectId}/${action}`)
      toast.success(`项目${action === 'pause' ? '暂停' : action === 'resume' ? '恢复' : '删除'}成功`)
      fetchDashboardData()
    } catch (error) {
      console.error('操作失败:', error)
      toast.error('操作失败')
    }
  }

  const handleUserAction = async (userId: string, action: 'suspend' | 'activate' | 'delete') => {
    try {
      if (action === 'delete') {
        if (!confirm('确定要删除这个用户吗？此操作不可撤销。')) return
      }
      
      await api.post(`/admin/users/${userId}/${action}`)
      toast.success(`用户${action === 'suspend' ? '暂停' : action === 'activate' ? '激活' : '删除'}成功`)
      fetchDashboardData()
    } catch (error) {
      console.error('操作失败:', error)
      toast.error('操作失败')
    }
  }

  const handleProjectApproval = async (projectId: string, approvalStatus: 'approved' | 'rejected', approvalNote?: string) => {
    try {
      console.log('发送审批请求:', {
        projectId,
        approvalStatus,
        approvalNote,
        url: `/admin/projects/${projectId}/approve`
      });

      const response = await api.post(`/admin/projects/${projectId}/approve`, {
        approvalStatus,
        approvalNote
      });

      console.log('审批响应:', response.data);
      toast.success(`项目${approvalStatus === 'approved' ? '审批通过' : '审批拒绝'}成功`);
      fetchDashboardData();
    } catch (error: any) {
      console.error('审批失败:', error);
      console.error('错误详情:', {
        status: error.response?.status,
        data: error.response?.data,
        message: error.message
      });
      
      // 显示更详细的错误信息
      const errorMessage = error.response?.data?.message || error.message || '审批失败';
      toast.error(errorMessage);
    }
  };

  const generateBlockchainData = async (projectId: string) => {
    setGeneratingBlockchainData(projectId);
    try {
      const response = await api.post(`/api/projects/${projectId}/generate-blockchain-data`);
      
      if (response.data.success) {
        toast.success('区块链数据生成成功！');
        fetchDashboardData();
      } else {
        throw new Error(response.data.message || '生成失败');
      }
    } catch (error: any) {
      console.error('生成区块链数据失败:', error);
      toast.error(`生成失败: ${error.message}`);
    } finally {
      setGeneratingBlockchainData(null);
    }
  };

  const batchGenerateBlockchainData = async () => {
    setBatchGenerating(true);
    try {
      const response = await api.post('/admin/projects/batch-generate-blockchain-data');
      
      if (response.data.success) {
        toast.success(`批量生成完成！成功: ${response.data.results.length}，失败: ${response.data.errors.length}`);
        fetchDashboardData(); // 刷新数据
      } else {
        throw new Error(response.data.message || '批量生成失败');
      }
    } catch (error: any) {
      console.error('批量生成失败:', error);
      toast.error(`批量生成失败: ${error.message}`);
    } finally {
      setBatchGenerating(false);
    }
  };

  if (loading) {
    return (
      <>
        <AdminNavbar />
        <div className="admin-container">
          <div className="loading-container">
            <div className="loading-spinner"></div>
            <p className="text-gray-600 mt-4">正在加载管理员面板...</p>
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <AdminNavbar />
      <div className="admin-container">
        <div className="admin-content">
          {/* 标签页导航 */}
          <div className="admin-tabs">
            <div className="admin-tabs-nav">
              {[
                { id: 'dashboard', label: '仪表板', icon: BarChart3 },
                { id: 'projects', label: '项目管理', icon: Eye },
                { id: 'approvals', label: '项目审批', icon: AlertTriangle },
                { id: 'users', label: '用户管理', icon: Users },
                { id: 'donations', label: '捐赠记录', icon: DollarSign },
                { id: 'settings', label: '系统设置', icon: Settings },
                { id: 'certificates', label: '证书管理', icon: Award }
              ].map((tab) => {
                const Icon = tab.icon
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`admin-tab ${activeTab === tab.id ? 'active' : ''}`}
                  >
                    <Icon className="admin-tab-icon h-5 w-5" />
                    {tab.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* 内容区域 */}
          <div className="admin-content-area">
            {activeTab === 'dashboard' && (
              <Dashboard />
            )}
            
            {activeTab === 'projects' && (
              <ProjectManagement 
                projects={projects} 
                onProjectAction={handleProjectAction}
                onRefresh={fetchDashboardData}
              />
            )}
            
            {activeTab === 'approvals' && (
              <ProjectApproval 
                projects={pendingProjects} 
                onApproval={handleProjectApproval}
                onRefresh={fetchDashboardData}
              />
            )}
            
            {activeTab === 'users' && (
              <UserManagement 
                users={users} 
                onUserAction={handleUserAction}
                onRefresh={fetchDashboardData}
              />
            )}
            
            {activeTab === 'donations' && (
              <DonationRecords donations={donations} />
            )}
            
            {activeTab === 'settings' && (
              <SystemSettings />
            )}

            {activeTab === 'certificates' && (
              <CertificateManagement onRefresh={fetchDashboardData} />
            )}
          </div>
        </div>
      </div>
    </>
  )
}
