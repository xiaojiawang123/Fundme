'use client'

import { useState } from 'react'
import { 
  CheckCircle, 
  XCircle, 
  Eye, 
  Clock, 
  User, 
  DollarSign, 
  Calendar,
  MessageSquare,
  AlertTriangle,
  Image as ImageIcon,
  RefreshCw,
  Loader2
} from 'lucide-react'
import toast from 'react-hot-toast'
import { api } from '@/lib/api'
import { ethers } from 'ethers'
import { getContract } from '@/lib/contract'

interface Project {
  _id: string
  title: string
  description: string
  targetAmount: number
  currentAmount: number
  deadline: string
  creator: {
    _id: string
    name: string
    email: string
  }
  createdAt: string
  approvalStatus: 'pending' | 'approved' | 'rejected'
  imageUrl?: string
  category?: string
  blockchainData?: {
    campaignId: string;
    nftFrameworkCID: string;
    durationInDays: number;
    creatorWalletAddress: string;
  };
}

interface ProjectApprovalProps {
  projects: Project[]
  onApproval: (projectId: string, status: 'approved' | 'rejected', note?: string) => void
  onRefresh: () => void
}

export default function ProjectApproval({ projects, onApproval, onRefresh }: ProjectApprovalProps) {
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)
  const [approvalNote, setApprovalNote] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [approvingProjectId, setApprovingProjectId] = useState<string | null>(null)
  const [generatingBlockchainData, setGeneratingBlockchainData] = useState<string | null>(null);
  const [blockchainLoading, setBlockchainLoading] = useState(false);

  // 修改 handleApproval 函数
  const handleApproval = async (projectId: string, status: 'approved' | 'rejected', note?: string) => {
    setApprovingProjectId(projectId);
    setBlockchainLoading(true);
    
    try {
      console.log('🔍 开始审批项目:', { projectId, status, note });
      
      // 检查 MetaMask 是否连接
      if (!window.ethereum) {
        throw new Error('请安装 MetaMask 钱包');
      }

      // 请求连接 MetaMask
      const accounts = await window.ethereum.request({ 
        method: 'eth_requestAccounts' 
      });
      
      if (accounts.length === 0) {
        throw new Error('用户拒绝了钱包连接');
      }

      const userAddress = accounts[0];
      console.log('✅ MetaMask 连接成功，地址:', userAddress);

      // 使用正确的合约配置
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      
      // 创建完整的合约 ABI（包含管理员函数）
      const contractABI = [
        // 管理员函数
        "function getOwner() external view returns (address)",
        "function setAdmin(address _addr, bool _isAdmin) external",
        "function isAdmin(address _addr) external view returns (bool)",
        "function approveCampaign(uint256 _campaignId) external",
        "function rejectCampaign(uint256 _campaignId, string memory _reason) external",
        "function nextCampaignId() external view returns (uint256)",
        "function campaigns(uint256) external view returns (uint256 id, address payable creator, string description, string nftFrameworkCID, uint256 targetAmount, uint256 totalDonated, uint256 deadline, bool withdrawn, bool refunded, bool paused)",
        "function approved(uint256) external view returns (bool)",
        "function rejected(uint256) external view returns (bool)"
      ];

      // 使用环境变量中的合约地址
      const contractAddress = process.env.NEXT_PUBLIC_FUNDME_PLATFORM_ADDRESS;
      if (!contractAddress) {
        throw new Error('合约地址未配置，请检查环境变量 NEXT_PUBLIC_FUNDME_PLATFORM_ADDRESS');
      }

      // 创建合约实例
      const contract = new ethers.Contract(contractAddress, contractABI, signer);
      console.log('📜 合约实例已创建，地址:', contractAddress);

      // 检查当前用户是否有管理员权限
      const isAdmin = await contract.isAdmin(userAddress);
      console.log('🔍 用户管理员权限检查结果:', isAdmin);
      
      if (!isAdmin) {
        throw new Error('当前钱包地址没有管理员权限');
      }

      // 获取合约中的下一个 campaignId
      const nextId = await contract.nextCampaignId();
      console.log('📋 合约中的 nextCampaignId:', nextId.toString());
      
      // 使用 nextCampaignId - 1 作为当前要审批的 campaignId
      const campaignId = nextId - BigInt(1);
      console.log('🔄 使用 campaignId:', campaignId.toString());

      // 调用智能合约进行审批
      let tx;
      if (status === 'approved') {
        console.log('✅ 开始区块链审批通过...');
        tx = await contract.approveCampaign(campaignId);
      } else {
        console.log('❌ 开始区块链审批拒绝...');
        tx = await contract.rejectCampaign(campaignId, note || '管理员拒绝');
      }

      console.log(' 审批交易已发送，交易哈希:', tx.hash);
      
      // 等待交易确认
      const receipt = await tx.wait();
      console.log('✅ 审批交易已确认，区块号:', receipt.blockNumber);

      // 区块链操作成功后，调用后端API更新数据库
      console.log('💾 开始更新数据库...');
      const response = await api.post(`/admin/projects/${projectId}/approve`, {
        approvalStatus: status,
        approvalNote: note
      });

      const result = response.data;
      
      console.log('✅ 审批成功:', result);
      
      // 显示成功消息
      const message = `项目${status === 'approved' ? '审批通过' : '审批拒绝'}成功 | 区块链交易哈希: ${tx.hash.slice(0, 10)}...`;
      toast.success(message);
      
      // 刷新项目列表
      onRefresh();

    } catch (error: any) {
      console.error('审批失败:', error);
      
      if (error.code === 4001) {
        toast.error('用户拒绝了钱包连接');
      } else if (error.code === -32002) {
        toast.error('请检查 MetaMask 弹窗并确认连接');
      } else {
        toast.error(`审批失败: ${error.message || '未知错误'}`);
      }
    } finally {
      setApprovingProjectId(null);
      setBlockchainLoading(false);
    }
  };

  const handleQuickApproval = async (project: Project, status: 'approved' | 'rejected') => {
    if (status === 'rejected') {
      // 拒绝时需要备注，打开模态框
      setSelectedProject(project)
      setApprovalNote('')
      setShowModal(true)
    } else {
      // 通过时直接审批
      await handleApproval(project._id, status)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await onRefresh()
      toast.success('数据已刷新')
    } catch (error) {
      toast.error('刷新失败')
    } finally {
      setRefreshing(false)
    }
  }

  const openProjectModal = (project: Project) => {
    setSelectedProject(project)
    setApprovalNote('')
    setShowModal(true)
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  // 修改第221-226行的 formatCurrency 函数
  const formatCurrency = (amount: number) => {
    // 如果金额小于0.0001，显示更多小数位
    if (amount < 0.0001) {
      return `${amount.toFixed(8)} KNS`
    }
    // 如果金额小于1，显示4位小数
    else if (amount < 1) {
      return `${amount.toFixed(4)} KNS`
    }
    // 如果金额大于等于1，显示2位小数
    else {
      return `${amount.toFixed(2)} KNS`
    }
  }

  const getDefaultImage = () => {
    return '/default-project-image.jpg'
  }

  const generateBlockchainData = async (projectId: string) => {
    setGeneratingBlockchainData(projectId);
    try {
      const response = await fetch(`/api/projects/${projectId}/generate-blockchain-data`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        const result = await response.json();
        toast.success('区块链数据生成成功！');
        // 刷新项目列表
        onRefresh();
      } else {
        const error = await response.json();
        throw new Error(error.message || '生成失败');
      }
    } catch (error: any) {
      console.error('生成区块链数据失败:', error);
      toast.error(`生成失败: ${error.message}`);
    } finally {
      setGeneratingBlockchainData(null);
    }
  };

  // 添加查看区块链状态的函数
  const checkBlockchainStatus = async (projectId: string) => {
    try {
      const response = await fetch(`/api/admin/projects/${projectId}/blockchain-status`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      if (response.ok) {
        const result = await response.json();
        console.log('区块链状态:', result.blockchainStatus);
        return result.blockchainStatus;
      }
    } catch (error) {
      console.error('获取区块链状态失败:', error);
    }
    return null;
  };

 
  const renderProjectActions = (project: Project) => {
    return (
      <div className="flex gap-2 items-center">
        <button
          onClick={() => handleQuickApproval(project, 'approved')}
          disabled={approvingProjectId === project._id}
          className="px-3 py-1 bg-green-500 text-white rounded hover:bg-green-600 disabled:opacity-50"
        >
          {approvingProjectId === project._id ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            '通过'
          )}
        </button>
        <button
          onClick={() => handleQuickApproval(project, 'rejected')}
          disabled={approvingProjectId === project._id}
          className="px-3 py-1 bg-red-500 text-white rounded hover:bg-red-600 disabled:opacity-50"
        >
          拒绝
        </button>
      </div>
    );
  };

  if (projects.length === 0) {
    return (
      <div className="admin-section">
        <div className="admin-section-header">
          <div className="header-left">
            <h2 className="admin-section-title">项目审批</h2>
          </div>
          <div className="header-right">
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className={`admin-refresh-btn ${refreshing ? 'refreshing' : ''}`}
            >
              <RefreshCw className={`refresh-icon ${refreshing ? 'spinning' : ''}`} />
              <span>{refreshing ? '刷新中...' : '刷新'}</span>
            </button>
          </div>
        </div>
        
        <div className="empty-state">
          <AlertTriangle className="empty-state-icon" />
          <h3 className="empty-state-title">暂无待审批项目</h3>
          <p className="empty-state-description">
            目前没有需要审批的项目，所有项目都已处理完毕。
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="admin-section">
      <div className="admin-section-header">
        <div className="header-left">
          <h2 className="admin-section-title">项目审批</h2>
        </div>
        <div className="header-right">
          <span className="pending-count">
            {projects.length} 个待审批项目
          </span>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className={`admin-refresh-btn ${refreshing ? 'refreshing' : ''}`}
          >
            <RefreshCw className={`refresh-icon ${refreshing ? 'spinning' : ''}`} />
            <span>{refreshing ? '刷新中...' : '刷新'}</span>
          </button>
        </div>
      </div>

      <div className="approval-grid">
        {projects.map((project) => (
          <div key={project._id} className="approval-card">
            <div className="approval-card-header">
              <h3 className="approval-card-title">{project.title}</h3>
              <span className="approval-status pending">待审批</span>
            </div>
            
            <div className="approval-card-content">
              {/* 可点击的项目图片 */}
              <div 
                className="approval-card-image clickable"
                onClick={() => openProjectModal(project)}
                title="点击查看详情"
              >
                <img 
                  src={project.imageUrl || getDefaultImage()} 
                  alt={project.title}
                  onError={(e) => {
                    const target = e.target as HTMLImageElement
                    target.src = getDefaultImage()
                  }}
                />
                <div className="image-overlay">
                  <Eye className="overlay-icon" />
                  <span>查看详情</span>
                </div>
              </div>
              
              <p className="approval-card-description">
                {project.description.length > 100 
                  ? `${project.description.substring(0, 100)}...` 
                  : project.description
                }
              </p>
              
              <div className="approval-card-details">
                <div className="detail-item">
                  <User className="detail-icon" />
                  <span>创建者: {project.creator.name}</span>
                </div>
                
                <div className="detail-item">
                  <DollarSign className="detail-icon" />
                  <span>目标金额: {formatCurrency(project.targetAmount)}</span>
                </div>
                
                <div className="detail-item">
                  <Calendar className="detail-icon" />
                  <span>截止日期: {formatDate(project.deadline)}</span>
                </div>
                
                <div className="detail-item">
                  <Clock className="detail-icon" />
                  <span>创建时间: {formatDate(project.createdAt)}</span>
                </div>
              </div>
            </div>
            
            <div className="approval-card-actions">
              <div className="approval-action-buttons">
                {renderProjectActions(project)}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 项目详情模态框 */}
      {showModal && selectedProject && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content project-detail-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <button
                onClick={() => setShowModal(false)}
                className="modal-back-btn"
              >
                ← 返回上一页
              </button>
              <button
                onClick={() => setShowModal(false)}
                className="modal-close"
              >
                ×
              </button>
            </div>
            
            <div className="modal-body project-detail-body">
              {/* 左侧：项目图片 */}
              <div className="modal-left-panel">
                <div className="project-image-container">
                  <img 
                    src={selectedProject.imageUrl || getDefaultImage()} 
                    alt={selectedProject.title}
                    className="project-detail-image"
                    onError={(e) => {
                      const target = e.target as HTMLImageElement
                      target.src = getDefaultImage()
                    }}
                  />
                  <div className="blockchain-tag">blockchain</div>
                  <div className="project-id">
                    <div>{selectedProject.title}</div>
                    <div>{selectedProject.category}</div>
                  </div>
                </div>
              </div>
              
              {/* 右侧：项目详情和操作 */}
              <div className="modal-right-panel">
                <div className="project-detail-content">
                  <h2 className="project-detail-title">{selectedProject.title}</h2>
                  
                  {/* 财务信息 */}
                  <div className="financial-info">
                    <div className="financial-item">
                      <span className="label">目标金额</span>
                      <span className="value">{formatCurrency(selectedProject.targetAmount)}</span>
                    </div>
                    <div className="financial-item">
                      <span className="label">已筹集</span>
                      <span className="value">{formatCurrency(selectedProject.currentAmount)}</span>
                    </div>
                  </div>
                  
                  {/* 进度条 */}
                  <div className="progress-section">
                    <div className="progress-bar">
                      <div 
                        className="progress-fill" 
                        style={{ 
                          width: `${Math.min((selectedProject.currentAmount / selectedProject.targetAmount) * 100, 100)}%` 
                        }}
                      ></div>
                    </div>
                    <span className="progress-text">
                      {Math.min((selectedProject.currentAmount / selectedProject.targetAmount) * 100, 100).toFixed(1)}% 完成
                    </span>
                  </div>
                  
                  {/* 关键指标 */}
                  <div className="metrics-cards">
                    <div className="metric-card">
                      <div className="metric-icon">
                        <User className="metric-icon-svg" />
                      </div>
                      <div className="metric-content">
                        <span className="metric-label">捐赠者</span>
                        <span className="metric-value">0</span>
                      </div>
                    </div>
                    <div className="metric-card">
                      <div className="metric-icon">
                        <Calendar className="metric-icon-svg" />
                      </div>
                      <div className="metric-content">
                        <span className="metric-label">结束日期</span>
                        <span className="metric-value">{formatDate(selectedProject.deadline)}</span>
                      </div>
                    </div>
                  </div>
                  
                  {/* 项目描述 */}
                  <div className="project-description-section">
                    <h3>项目描述</h3>
                    <p>{selectedProject.description}</p>
                  </div>
                  
                  {/* 项目信息 */}
                  <div className="project-info-section">
                    <div className="info-item">
                      <User className="info-icon" />
                      <span>创建者: {selectedProject.creator.name}</span>
                    </div>
                    <div className="info-item">
                      <Clock className="info-icon" />
                      <span>创建时间: {formatDate(selectedProject.createdAt)}</span>
                    </div>
                  </div>
                  
                  {/* 审批备注 */}
                  <div className="approval-note-section">
                    <label className="approval-note-label">
                      <MessageSquare className="note-icon" />
                      审批备注 (可选)
                    </label>
                    <textarea
                      value={approvalNote}
                      onChange={(e) => setApprovalNote(e.target.value)}
                      placeholder="请输入审批备注..."
                      className="approval-note-input"
                      rows={3}
                    />
                  </div>
                  
                  {/* 操作按钮 */}
                  <div className="action-buttons">
                    <button
                      onClick={() => handleApproval(selectedProject._id, 'rejected', approvalNote)}
                      className="action-btn reject-btn"
                      disabled={loading}
                    >
                      <XCircle className="btn-icon" />
                      拒绝项目
                    </button>
                    <button
                      onClick={() => handleApproval(selectedProject._id, 'approved', approvalNote)}
                      className="action-btn approve-btn"
                      disabled={loading}
                    >
                      <CheckCircle className="btn-icon" />
                      通过项目
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
