// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";

contract Donation is ERC721URIStorage {
    // 用简单的 uint256 替换 Counters
    uint256 private _tokenIds;
    uint256 private _certificateIds;
    
    // ===== Admin & Approval =====
    address public owner;
    mapping(address => bool) public admins;
    mapping(uint256 => bool) public approved; // campaignId => approved
    mapping(uint256 => bool) public rejected; // campaignId => rejected

    event CampaignApproved(uint256 indexed id, address approver);
    event CampaignRejected(uint256 indexed id, address rejector, string reason);

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }

    modifier onlyAdmin() {
        require(admins[msg.sender] || msg.sender == owner, "Only admin");
        _;
    }
    
    // ===== 数字证书相关结构 =====
    struct Certificate {
        uint256 id;
        string title;
        string description;
        string icon;
        string rarity; // "common", "rare", "epic", "legendary"
        bool isActive;
        uint256 createdAt;
    }
    
    struct CertificateCondition {
        string conditionType; // "projects_created", "donations_made", "donation_amount", etc.
        uint256 target;
        string description;
    }
    
    struct UserCertificate {
        uint256 certificateId;
        uint256 tokenId;
        bool isClaimed;
        uint256 claimedAt;
        uint256[] progress; // 对应条件的完成进度
    }
    
    // 证书存储
    mapping(uint256 => Certificate) public certificates;
    mapping(uint256 => CertificateCondition[]) public certificateConditions;
    mapping(address => UserCertificate[]) public userCertificates;
    mapping(address => mapping(uint256 => bool)) public hasCertificate; // user => certificateId => has
    
    // 用户统计数据（用于检查证书条件）
    mapping(address => uint256) public userProjectCount;
    mapping(address => uint256) public userDonationCount;
    mapping(address => uint256) public userTotalDonated;
    mapping(address => uint256) public userProjectsSupported;
    
    // 证书相关事件
    event CertificateCreated(uint256 indexed id, string title, string rarity);
    event CertificateMinted(uint256 indexed certificateId, address indexed user, uint256 tokenId);
    event UserStatsUpdated(address indexed user, uint256 projectCount, uint256 donationCount, uint256 totalDonated);
    
    struct Campaign {
        uint256 id;               // 活动 ID
        address payable creator;  // 发起人（也是受益人）
        string description;       // 活动内容（可存 IPFS 哈希）
        string nftFrameworkCID;   // NFT框架的IPFS CID
        
        uint256 targetAmount;     // 目标金额
        uint256 totalDonated;     // 已捐赠金额
        uint256 deadline;         // 截止时间（时间戳）
        bool withdrawn;           // 是否已提现
        bool refunded;            // 是否已退款
        bool paused;              // 是否已暂停
    }

    struct DonationInfo {
        address donor;    // 捐赠人
        uint256 amount;   // 捐赠金额
    }

    constructor() ERC721("AchievementCertificate", "ACERT") {
        owner = msg.sender;
        admins[msg.sender] = true;
    }

    mapping(uint256 => Campaign) public campaigns;                // 活动 ID => 活动信息
    mapping(uint256 => DonationInfo[]) public campaignDonations;  // 活动 ID => 捐赠记录
    uint256 public nextCampaignId;                                // 下一个活动 ID

    event CampaignCreated(uint256 indexed id, address creator, string description, uint256 targetAmount, uint256 deadline);
    event DonationReceived(uint256 indexed campaignId, address donor, uint256 amount);
    event Withdrawn(uint256 indexed campaignId, uint256 amount);
    event Refunded(uint256 indexed campaignId, address donor, uint256 amount);
    
    // NFT 相关事件
    event NFTMetadataUpdated(uint256 indexed tokenId, string newMetadataCID);
    event BatchNFTMetadataUpdated(uint256[] tokenIds, string[] newMetadataCIDs);
  
    function _baseURI() internal pure override returns (string memory) {
        return "https://plum-tough-magpie-802.mypinata.cloud/ipfs/"; // 你的 Pinata 网关前缀
    }

    // ========== Admin & Approval ==========
    function getOwner() external view returns (address) {
        return owner;
    }

    function setAdmin(address _addr, bool _isAdmin) external onlyOwner {
        admins[_addr] = _isAdmin;
    }

    function isAdmin(address _addr) external view returns (bool) {
        return admins[_addr] || _addr == owner;
    }

    function approveCampaign(uint256 _campaignId) external onlyAdmin {
        require(!approved[_campaignId], "Already approved");
        require(!rejected[_campaignId], "Already rejected");
        require(campaigns[_campaignId].creator != address(0), "Campaign not found");
        approved[_campaignId] = true;
        emit CampaignApproved(_campaignId, msg.sender);
    }

    function rejectCampaign(uint256 _campaignId, string memory _reason) external onlyAdmin {
        require(!approved[_campaignId], "Already approved");
        require(!rejected[_campaignId], "Already rejected");
        require(campaigns[_campaignId].creator != address(0), "Campaign not found");
        rejected[_campaignId] = true;
        emit CampaignRejected(_campaignId, msg.sender, _reason);
    }

    // ========== 数字证书管理功能 ==========
    
    // 管理员创建证书
    function createCertificate(
        string memory _title,
        string memory _description,
        string memory _icon,
        string memory _rarity,
        string[] memory _conditionTypes,
        uint256[] memory _targets,
        string[] memory _descriptions
    ) external onlyAdmin {
        require(bytes(_title).length > 0, "Title cannot be empty");
        require(bytes(_rarity).length > 0, "Rarity cannot be empty");
        require(_conditionTypes.length == _targets.length, "Arrays length mismatch");
        require(_conditionTypes.length == _descriptions.length, "Arrays length mismatch");
        
        uint256 certificateId = _certificateIds++;
        
        certificates[certificateId] = Certificate({
            id: certificateId,
            title: _title,
            description: _description,
            icon: _icon,
            rarity: _rarity,
            isActive: true,
            createdAt: block.timestamp
        });
        
        // 添加条件
        for (uint256 i = 0; i < _conditionTypes.length; i++) {
            certificateConditions[certificateId].push(CertificateCondition({
                conditionType: _conditionTypes[i],
                target: _targets[i],
                description: _descriptions[i]
            }));
        }
        
        emit CertificateCreated(certificateId, _title, _rarity);
    }
    
    // 更新证书状态
    function updateCertificateStatus(uint256 _certificateId, bool _isActive) external onlyAdmin {
        require(certificates[_certificateId].id == _certificateId, "Certificate not found");
        certificates[_certificateId].isActive = _isActive;
    }
     // 获取所有证书信息
    function getAllCertificates() external view returns (
        uint256[] memory ids,
        string[] memory titles,
        string[] memory descriptions,
        string[] memory icons,
        string[] memory rarities,
        bool[] memory isActives,
        uint256[] memory createdAts
    ) {
        uint256 totalCertificates = _certificateIds;
        
        // 初始化返回数组
        ids = new uint256[](totalCertificates);
        titles = new string[](totalCertificates);
        descriptions = new string[](totalCertificates);
        icons = new string[](totalCertificates);
        rarities = new string[](totalCertificates);
        isActives = new bool[](totalCertificates);
        createdAts = new uint256[](totalCertificates);
        
        // 填充数组
        for (uint256 i = 0; i < totalCertificates; i++) {
            Certificate storage cert = certificates[i];
            ids[i] = cert.id;
            titles[i] = cert.title;
            descriptions[i] = cert.description;
            icons[i] = cert.icon;
            rarities[i] = cert.rarity;
            isActives[i] = cert.isActive;
            createdAts[i] = cert.createdAt;
        }
    }
    
    // 获取单个证书的完整信息（包括条件）
    function getCertificateWithConditions(uint256 _certificateId) external view returns (
        uint256 id,
        string memory title,
        string memory description,
        string memory icon,
        string memory rarity,
        bool isActive,
        uint256 createdAt,
        string[] memory conditionTypes,
        uint256[] memory targets,
        string[] memory descriptions
    ) {
        require(certificates[_certificateId].id == _certificateId, "Certificate not found");
        
        Certificate storage cert = certificates[_certificateId];
        CertificateCondition[] storage conditions = certificateConditions[_certificateId];
        
        id = cert.id;
        title = cert.title;
        description = cert.description;
        icon = cert.icon;
        rarity = cert.rarity;
        isActive = cert.isActive;
        createdAt = cert.createdAt;
        
        // 获取条件信息
        uint256 conditionCount = conditions.length;
        conditionTypes = new string[](conditionCount);
        targets = new uint256[](conditionCount);
        descriptions = new string[](conditionCount);
        
        for (uint256 i = 0; i < conditionCount; i++) {
            conditionTypes[i] = conditions[i].conditionType;
            targets[i] = conditions[i].target;
            descriptions[i] = conditions[i].description;
        }
    }
    
    // 获取证书总数
    function getCertificateCount() external view returns (uint256) {
        return _certificateIds;
    }
    // 检查用户是否满足证书条件
    function checkCertificateEligibility(address _user, uint256 _certificateId) public view returns (bool eligible, uint256[] memory progress) {
        // 直接使用 certificates[_certificateId] 而不是创建未使用的变量
        require(certificates[_certificateId].id == _certificateId, "Certificate not found");
        require(certificates[_certificateId].isActive, "Certificate not active");
        
        CertificateCondition[] storage conditions = certificateConditions[_certificateId];
        progress = new uint256[](conditions.length);
        eligible = true; 

        for (uint256 i = 0; i < conditions.length; i++) {
            string memory conditionType = conditions[i].conditionType;
            uint256 target = conditions[i].target;
            uint256 current = 0;
            
            if (keccak256(bytes(conditionType)) == keccak256(bytes("projects_created"))) {
                current = userProjectCount[_user];
            } else if (keccak256(bytes(conditionType)) == keccak256(bytes("donations_made"))) {
                current = userDonationCount[_user];
            } else if (keccak256(bytes(conditionType)) == keccak256(bytes("donation_amount"))) {
                current = userTotalDonated[_user];
            } else if (keccak256(bytes(conditionType)) == keccak256(bytes("projects_supported"))) {
                current = userProjectsSupported[_user];
            }
            
            progress[i] = current;
            if (current < target) {
                eligible = false;
            }
        }
        
        
    }
    
    // 用户铸造证书NFT
    function mintCertificate(uint256 _certificateId) external {
        require(!hasCertificate[msg.sender][_certificateId], "Already has this certificate");
        
        (bool eligible, uint256[] memory progress) = checkCertificateEligibility(msg.sender, _certificateId);
        require(eligible, "Conditions not met");
        
        // 铸造 NFT
        uint256 newTokenId = ++_tokenIds;
        
        // 生成证书元数据URI
        string memory tokenURI = _generateCertificateMetadata(_certificateId, msg.sender);
        
        _mint(msg.sender, newTokenId);
        _setTokenURI(newTokenId, tokenURI);
        
        // 记录用户证书
        userCertificates[msg.sender].push(UserCertificate({
            certificateId: _certificateId,
            tokenId: newTokenId,
            isClaimed: true,
            claimedAt: block.timestamp,
            progress: progress
        }));
        
        hasCertificate[msg.sender][_certificateId] = true;
        
        emit CertificateMinted(_certificateId, msg.sender, newTokenId);
    }
    
    // 生成证书元数据
    function _generateCertificateMetadata(uint256 _certificateId, address _user) internal pure returns (string memory) {
        // 直接使用参数，不需要创建未使用的变量
        return string(abi.encodePacked(
            "ipfs://",
            _generateMetadataHash(_certificateId, _user)
        ));
    }
    
    // 生成元数据哈希（简化版本）
    function _generateMetadataHash(uint256 _certificateId, address _user) internal pure returns (string memory) {
        // 使用参数来生成更真实的哈希，但使用更简单的方法
        return string(abi.encodePacked(
            "Qm",
            _uint2str(_certificateId),
            _address2str(_user)
        ));
    }
    
    // 添加缺失的辅助函数：uint转string
    function _uint2str(uint256 _i) internal pure returns (string memory) {
        if (_i == 0) return "0";
        uint256 j = _i;
        uint256 length;
        while (j != 0) {
            length++;
            j /= 10;
        }
        bytes memory bstr = new bytes(length);
        uint256 k = length;
        while (_i != 0) {
            k -= 1;
            uint8 temp = (48 + uint8(_i - _i / 10 * 10));
            bytes1 b1 = bytes1(temp);
            bstr[k] = b1;
            _i /= 10;
        }
        return string(bstr);
    }
    
    // 添加缺失的辅助函数：address转string
    function _address2str(address _addr) internal pure returns (string memory) {
        bytes memory b = new bytes(20);
        for (uint256 i = 0; i < 20; i++) {
            b[i] = bytes1(uint8(uint256(uint160(_addr)) / (2**(8*(19 - i)))));
        }
        return string(b);
    }
    
    // ========== 用户统计更新功能 ==========
    
    // 更新用户项目创建数量
    function updateUserProjectCount(address _user) external onlyAdmin {
        userProjectCount[_user]++;
        emit UserStatsUpdated(_user, userProjectCount[_user], userDonationCount[_user], userTotalDonated[_user]);
    }
    
    // 更新用户捐赠统计
    function updateUserDonationStats(address _user, uint256 _amount) external onlyAdmin {
        userDonationCount[_user]++;
        userTotalDonated[_user] += _amount;
        emit UserStatsUpdated(_user, userProjectCount[_user], userDonationCount[_user], userTotalDonated[_user]);
    }
    
    // 更新用户支持项目数量
    function updateUserProjectsSupported(address _user) external onlyAdmin {
        userProjectsSupported[_user]++;
        emit UserStatsUpdated(_user, userProjectCount[_user], userDonationCount[_user], userTotalDonated[_user]);
    }
    
    // ========== 查询功能 ==========
    
    // 获取用户所有证书
    function getUserCertificates(address _user) external view returns (UserCertificate[] memory) {
        return userCertificates[_user];
    }
    
    // 获取证书条件
    function getCertificateConditions(uint256 _certificateId) external view returns (CertificateCondition[] memory) {
        return certificateConditions[_certificateId];
    }
    
    // 获取用户统计数据
    function getUserStats(address _user) external view returns (
        uint256 projectCount,
        uint256 donationCount,
        uint256 totalDonated,
        uint256 projectsSupported
    ) {
        return (
            userProjectCount[_user],
            userDonationCount[_user],
            userTotalDonated[_user],
            userProjectsSupported[_user]
        );
    }
    
    // 检查用户是否拥有特定证书
    function userHasCertificate(address _user, uint256 _certificateId) external view returns (bool) {
        return hasCertificate[_user][_certificateId];
    }

    // 创建募捐活动
    function createCampaign(
        string memory _description, 
        uint256 _targetAmount, 
        uint256 _durationInDays,
        string memory _nftFrameworkCID
    ) external {
        require(_targetAmount > 0, "The target amount must be greater than 0");
        require(_durationInDays > 0, "The deadline must be greater than 0");
        require(bytes(_nftFrameworkCID).length > 0, "NFT framework CID cannot be empty");

        uint256 campaignId = nextCampaignId++;
        campaigns[campaignId] = Campaign({
            id: campaignId,
            creator: payable(msg.sender),
            description: _description,
            nftFrameworkCID: _nftFrameworkCID,
            targetAmount: _targetAmount,
            totalDonated: 0,
            deadline: block.timestamp + (_durationInDays * 1 days),
            withdrawn: false,
            refunded: false,
            paused: false
        });

        // 更新用户项目创建统计
        userProjectCount[msg.sender]++;

        emit CampaignCreated(campaignId, msg.sender, _description, _targetAmount, block.timestamp + (_durationInDays * 1 days));
    }

    // 捐赠ETH
    function donateETH(uint256 _campaignId) external payable {
        Campaign storage campaign = campaigns[_campaignId];
        require(block.timestamp < campaign.deadline, "The event has ended");
        require(msg.value > 0, "The amount of the donation must be greater than 0");
        require(approved[_campaignId], "Campaign not approved");

        campaign.totalDonated += msg.value;
        campaignDonations[_campaignId].push(DonationInfo({
            donor: msg.sender,
            amount: msg.value
        }));

        // 更新用户捐赠统计
        userDonationCount[msg.sender]++;
        userTotalDonated[msg.sender] += msg.value;
        
        // 检查是否是首次支持该项目
        bool isFirstTimeSupporting = true;
        for (uint256 i = 0; i < campaignDonations[_campaignId].length - 1; i++) {
            if (campaignDonations[_campaignId][i].donor == msg.sender) {
                isFirstTimeSupporting = false;
                break;
            }
        }
        
        if (isFirstTimeSupporting) {
            userProjectsSupported[msg.sender]++;
        }

        emit DonationReceived(_campaignId, msg.sender, msg.value);
    }

    // 查看活动捐赠记录
    function getDonations(uint256 _campaignId) external view returns (DonationInfo[] memory) {
        return campaignDonations[_campaignId];
    }

    // 提现（活动结束且达到目标金额）
    function withdraw(uint256 _campaignId) external {
        Campaign storage campaign = campaigns[_campaignId];
        require(msg.sender == campaign.creator, "Only the promoter can withdraw");
        require(block.timestamp >= campaign.deadline, "The event is not over yet");
        require(campaign.totalDonated >= campaign.targetAmount, "Goals not achieved");
        require(!campaign.withdrawn, "Withdrawn");

        campaign.withdrawn = true;
        uint256 amount = campaign.totalDonated;
        campaign.creator.transfer(amount);

        emit Withdrawn(_campaignId, amount);
    }

    // 退款（活动结束且未达到目标金额）
    function refund(uint256 _campaignId) external {
        Campaign storage campaign = campaigns[_campaignId];
        require(block.timestamp >= campaign.deadline, "The event is not over yet");
        require(campaign.totalDonated < campaign.targetAmount, "Goals achieved, no refund");
        require(!campaign.refunded, "Refunded");
        
        DonationInfo[] storage donations = campaignDonations[_campaignId];
        campaign.refunded = true;
        for (uint256 i = 0; i < donations.length; i++) {
            payable(donations[i].donor).transfer(donations[i].amount);
            emit Refunded(_campaignId, donations[i].donor, donations[i].amount);
        }
    }
    
    // ========== NFT元数据管理功能 ==========
    
    // 更新NFT元数据URI（任何人都可以调用，用于后台服务更新）
    function updateNFTMetadata(uint256 _tokenId, string memory _newMetadataCID) external {
        require(ownerOf(_tokenId) != address(0), "Token does not exist");
        require(bytes(_newMetadataCID).length > 0, "Metadata CID cannot be empty");
        
        _setTokenURI(_tokenId, _newMetadataCID);
        
        emit NFTMetadataUpdated(_tokenId, _newMetadataCID);
    }
    
    // 批量更新NFT元数据URI
    function batchUpdateNFTMetadata(
        uint256[] memory _tokenIdArray, 
        string[] memory _newMetadataCIDs
    ) external {
        require(_tokenIdArray.length == _newMetadataCIDs.length, "Arrays length mismatch");
        
        for (uint256 i = 0; i < _tokenIdArray.length; i++) {
            require(ownerOf(_tokenIdArray[i]) != address(0), "Token does not exist");
            require(bytes(_newMetadataCIDs[i]).length > 0, "Metadata CID cannot be empty");
            
            _setTokenURI(_tokenIdArray[i], _newMetadataCIDs[i]);
        }
        
        emit BatchNFTMetadataUpdated(_tokenIdArray, _newMetadataCIDs);
    }
    
    // 获取活动的NFT框架CID
    function getCampaignNFTFrameworkCID(uint256 _campaignId) external view returns (string memory) {
        return campaigns[_campaignId].nftFrameworkCID;
    }
}