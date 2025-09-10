require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || 'default-jwt-secret'; 
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:37017/fundme';

// 连接 MongoDB
mongoose.connect(MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => {
  console.log('✅ 服务器已连接到 MongoDB');
})
.catch(err => {
  console.error('❌ MongoDB 连接失败:', err.message);
  console.log('💡 请检查 MongoDB 是否正在运行');
});

// 定义数据模型
const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  walletAddress: String,
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const projectSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, required: true },
  targetAmount: { type: Number, required: true },
  currentAmount: { type: Number, default: 0 },
  creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  category: { type: String, required: true },
  imageUrl: String,
  deadline: { type: Date, required: true },
  status: { type: String, enum: ['pending', 'active', 'completed', 'cancelled'], default: 'pending' },
  approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  approvalNote: { type: String, default: '' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
  blockchainData: {
    campaignId: String,
    contractAddress: String,
    nftFrameworkCID: String,
    durationInDays: Number,
    creatorWalletAddress: String
  },
  withdrawn: { type: Boolean, default: false }
});

const donationSchema = new mongoose.Schema({
  project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
  donor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  amount: { type: Number, required: true },
  message: String,
  transactionHash: String,
  createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', userSchema);
const Project = mongoose.model('Project', projectSchema);
const Donation = mongoose.model('Donation', donationSchema);

// 中间件
app.use(cors());
app.use(express.json());

// 认证中间件
const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: '访问令牌缺失' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return res.status(403).json({ message: '用户不存在' });
    }
    req.user = user;
    next();
  } catch (error) {
    return res.status(403).json({ message: '无效的访问令牌' });
  }
};

// 管理员权限中间件
const requireAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: '需要管理员权限' });
  }
  next();
};

// 将模型设置为全局变量，供路由使用
app.locals.User = User;
app.locals.Project = Project;
app.locals.Donation = Donation;

// 管理员路由
app.use('/api/admin', require('../routes/admin'));

// 路由

// 健康检查
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
  });
});

// 用户注册
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, role } = req.body;

    // 验证输入
    if (!name || !email || !password) {
      return res.status(400).json({ message: '请填写所有必填字段' });
    }

    // 检查邮箱格式
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: '邮箱格式不正确' });
    }

    // 检查密码长度
    if (password.length < 6) {
      return res.status(400).json({ message: '密码至少需要6个字符' });
    }

    // 检查用户是否已存在
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: '该邮箱已被注册' });
    }

    // 加密密码
    const hashedPassword = await bcrypt.hash(password, 12);

    // 创建用户
    const user = new User({
      name,
      email,
      password: hashedPassword,
      role: role || 'user'
    });

    await user.save();

    // 生成 JWT token
    const token = jwt.sign(
      { id: user._id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      message: '注册成功',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error('注册错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

// 钱包绑定API
app.post('/api/auth/connect-wallet', authenticateToken, async (req, res) => {
  try {
    const { walletAddress } = req.body;
    
    if (!walletAddress) {
      return res.status(400).json({ message: '钱包地址不能为空' });
    }

    // 验证钱包地址格式
    if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
      return res.status(400).json({ message: '无效的钱包地址格式' });
    }

    // 检查该钱包地址是否已被其他用户绑定
    const existingUser = await User.findOne({ 
      walletAddress: walletAddress.toLowerCase(),
      _id: { $ne: req.user.id } // 排除当前用户
    });

    if (existingUser) {
      return res.status(400).json({ message: '该钱包地址已被其他用户绑定' });
    }

    // 更新用户的钱包地址
    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      { walletAddress: walletAddress.toLowerCase() },
      { new: true }
    ).select('-password');

    res.json({ message: '钱包地址绑定成功', user: updatedUser });
  } catch (error) {
    console.error('绑定钱包地址失败:', error);
    res.status(500).json({ message: '绑定钱包地址失败' });
  }
});

// 用户登录
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // 验证输入
    if (!email || !password) {
      return res.status(400).json({ message: '请填写邮箱和密码' });
    }

    // 查找用户
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: '邮箱或密码错误' });
    }

    // 验证密码
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ message: '邮箱或密码错误' });
    }

    // 生成 JWT token
    const token = jwt.sign(
      { id: user._id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: '登录成功',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error('登录错误:', error);
    res.status(500).json({ message: '服务器错误' });
  }
});

// 获取当前用户信息
app.get('/api/auth/me', authenticateToken, async (req, res) => {
  try {
    res.json({
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      walletAddress: req.user.walletAddress
    });
  } catch (error) {
    console.error('获取用户信息错误:', error);
    res.status(500).json({ message: '获取用户信息失败' });
  }
});

// 用户登出
app.post('/api/auth/logout', authenticateToken, (req, res) => {
  res.json({ message: '登出成功' });
});

// 更新用户信息
app.put('/api/auth/profile', authenticateToken, async (req, res) => {
  try {
    const { name, walletAddress } = req.body;
    
    const updateData = {};
    if (name) updateData.name = name;
    if (walletAddress) updateData.walletAddress = walletAddress;
    updateData.updatedAt = new Date();

    const user = await User.findByIdAndUpdate(
      req.user._id,
      updateData,
      { new: true, runValidators: true }
    ).select('-password');

    res.json({
      message: '用户信息更新成功',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        walletAddress: user.walletAddress
      }
    });
  } catch (error) {
    console.error('更新用户信息错误:', error);
    res.status(500).json({ message: '更新用户信息失败' });
  }
});

// 获取项目列表（只显示已审批的项目）
app.get('/api/projects', async (req, res) => {
  try {
    const { page = 1, limit = 10, category, status, search } = req.query;
    
    const query = { approvalStatus: 'approved' }; // 只显示已审批的项目
    if (category) query.category = category;
    if (status) query.status = status;
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    const skip = (page - 1) * limit;
    
    const projects = await Project.find(query)
      .populate('creator', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    // 为每个项目获取捐赠者数量
    const projectsWithDonors = await Promise.all(
      projects.map(async (project) => {
        const donorsCount = await Donation.countDocuments({ project: project._id });
        return {
          ...project.toObject(),
          donors: donorsCount
        };
      })
    );

    const total = await Project.countDocuments(query);

    res.json({
      projects: projectsWithDonors,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('获取项目列表错误:', error);
    res.status(500).json({ message: '获取项目列表失败' });
  }
});

// 获取项目详情
app.get('/api/projects/:id', async (req, res) => {
  try {
    const project = await Project.findById(req.params.id)
      .populate('creator', 'name email');

    if (!project) {
      return res.status(404).json({ message: '项目不存在' });
    }

    // 获取捐赠记录
    const donations = await Donation.find({ project: req.params.id })
      .populate('donor', 'name email')
      .sort({ createdAt: -1 });

    res.json({
      ...project.toObject(),
      donations
    });
  } catch (error) {
    console.error('获取项目详情错误:', error);
    res.status(500).json({ message: '获取项目详情失败' });
  }
});

// 创建项目（需要登录）
app.post('/api/projects', authenticateToken, async (req, res) => {
  try {
    const { title, description, targetAmount, category, imageUrl, deadline, blockchainData } = req.body;

    // 验证输入
    if (!title || !description || !targetAmount || !category || !deadline) {
      return res.status(400).json({ message: '请填写所有必填字段' });
    }

    if (targetAmount <= 0) {
      return res.status(400).json({ message: '目标金额必须大于0' });
    }

    const project = new Project({
      title,
      description,
      targetAmount,
      category,
      imageUrl,
      deadline: new Date(deadline),
      creator: req.user._id,
      approvalStatus: 'pending', 
      status: 'pending',
      blockchainData: blockchainData || null // 添加 blockchainData 字段
    });

    await project.save();

    res.status(201).json({
      message: '项目创建成功，等待管理员审批',
      project
    });
  } catch (error) {
    console.error('创建项目错误:', error);
    res.status(500).json({ message: '创建项目失败' });
  }
});

// 更新项目
app.put('/api/projects/:id', authenticateToken, async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    
    if (!project) {
      return res.status(404).json({ message: '项目不存在' });
    }

    if (project.creator.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: '无权限修改此项目' });
    }

    const updatedProject = await Project.findByIdAndUpdate(
      req.params.id,
      { ...req.body, updatedAt: new Date() },
      { new: true, runValidators: true }
    ).populate('creator', 'name email');

    res.json({
      message: '项目更新成功',
      project: updatedProject
    });
  } catch (error) {
    console.error('更新项目错误:', error);
    res.status(500).json({ message: '更新项目失败' });
  }
});

// 删除项目
app.delete('/api/projects/:id', authenticateToken, async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    
    if (!project) {
      return res.status(404).json({ message: '项目不存在' });
    }

    if (project.creator.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: '无权限删除此项目' });
    }

    await Project.findByIdAndDelete(req.params.id);
    await Donation.deleteMany({ project: req.params.id });

    res.json({ message: '项目删除成功' });
  } catch (error) {
    console.error('删除项目错误:', error);
    res.status(500).json({ message: '删除项目失败' });
  }
});

// 创建捐赠
app.post('/api/donations', authenticateToken, async (req, res) => {
  try {
    const { projectId, amount, message } = req.body;

    
    if (!projectId || !amount) {
      return res.status(400).json({ message: '请填写项目ID和捐赠金额' });
    }

    if (amount <= 0) {
      return res.status(400).json({ message: '捐赠金额必须大于0' });
    }

    
    const project = await Project.findById(projectId);
    if (!project) {
      return res.status(404).json({ message: '项目不存在' });
    }

    if (project.status !== 'active') {
      return res.status(400).json({ message: '项目已结束，无法捐赠' });
    }

    // 创建捐赠记录
    const donation = new Donation({
      project: projectId,
      donor: req.user._id,
      amount,
      message
    });

    await donation.save();

    
    project.currentAmount += amount;
    if (project.currentAmount >= project.targetAmount) {
      project.status = 'completed';
    }
    await project.save();

    res.status(201).json({
      message: '捐赠成功',
      donation: {
        ...donation.toObject(),
        donor: {
          id: req.user._id,
          name: req.user.name,
          email: req.user.email
        }
      }
    });
  } catch (error) {
    console.error('创建捐赠错误:', error);
    res.status(500).json({ message: '创建捐赠失败' });
  }
});

// 获取用户捐赠记录
app.get('/api/user/donations', authenticateToken, async (req, res) => {
  try {
    const donations = await Donation.find({ donor: req.user._id })
      .populate('project', 'title description imageUrl')
      .sort({ createdAt: -1 });

    res.json(donations);
  } catch (error) {
    console.error('获取捐赠记录错误:', error);
    res.status(500).json({ message: '获取捐赠记录失败' });
  }
});

// 获取用户创建的项目
app.get('/api/user/projects', authenticateToken, async (req, res) => {
  try {
    const projects = await Project.find({ creator: req.user._id })
      .populate('approvedBy', 'name email')
      .sort({ createdAt: -1 });

    res.json(projects);
  } catch (error) {
    console.error('获取用户项目错误:', error);
    res.status(500).json({ message: '获取用户项目失败' });
  }
});

// 审批项目，只更新数据库
app.post('/api/admin/projects/:id/approve', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { approvalStatus, approvalNote } = req.body;
    
    if (!['approved', 'rejected'].includes(approvalStatus)) {
      return res.status(400).json({ message: '无效的审批状态' });
    }

    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: '项目不存在' });
    }

    if (project.approvalStatus !== 'pending') {
      return res.status(400).json({ message: '项目已被审批' });
    }

    
    console.log('💾 开始数据库审批更新...');
    const updateData = {
      approvalStatus,
      approvalNote: approvalNote || '',
      approvedBy: req.user._id,
      approvedAt: new Date()
    };

    
    if (approvalStatus === 'approved') {
      updateData.status = 'active';
    }

    const updatedProject = await Project.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    ).populate('creator', 'name email')
     .populate('approvedBy', 'name email');

    console.log('✅ 数据库审批更新成功');

    
    res.json({
      message: `项目${approvalStatus === 'approved' ? '审批通过' : '审批拒绝'}成功`,
      project: updatedProject
    });

  } catch (error) {
    console.error('❌ 审批项目错误:', error);
    res.status(500).json({ message: '审批项目失败' });
  }
});


app.use((err, req, res, next) => {
  console.error('服务器错误:', err);
  res.status(500).json({ message: '服务器内部错误' });
});


app.use('*', (req, res) => {
  res.status(404).json({ message: '接口不存在' });
});

// 启动服务器
app.listen(PORT, async () => {
  console.log(` API 服务器运行在 http://localhost:${PORT}`);
  console.log(`📊 健康检查: http://localhost:${PORT}/api/health`);
  console.log(`🗄️  MongoDB: ${MONGODB_URI}`);
});

module.exports = app;
