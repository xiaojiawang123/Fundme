// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./Donation.sol";
import "./FundMeToken.sol";

contract FundMePlatform is Donation {
    FundMeToken public fundMeToken;
    mapping(uint256 => mapping(address => uint256)) public campaignTokenDonations;
    mapping(uint256 => uint256) public campaignTotalTokenDonations;
    
    event TokenDonationReceived(uint256 indexed campaignId, address donor, uint256 amount);
    
    // 修改构造函数，接受代币合约地址作为参数
    constructor(address _tokenAddress) {
        fundMeToken = FundMeToken(_tokenAddress);  // 使用已部署的代币合约
    }
    
  
    function donateTokens(uint256 _campaignId, uint256 _amount) external {
        require(_amount > 0, "A");
        require(fundMeToken.balanceOf(msg.sender) >= _amount, "B");
        
        Campaign storage c = campaigns[_campaignId];
        require(block.timestamp < c.deadline, "C");
        require(approved[_campaignId], "D");
        require(!c.paused, "E");
        
        fundMeToken.transferFrom(msg.sender, address(this), _amount);
        
        campaignTokenDonations[_campaignId][msg.sender] += _amount;
        campaignTotalTokenDonations[_campaignId] += _amount;
        
        userDonationCount[msg.sender]++;
        userTotalDonated[msg.sender] += _amount;
        
        bool first = true;
        for (uint256 i = 0; i < campaignDonations[_campaignId].length; i++) {
            if (campaignDonations[_campaignId][i].donor == msg.sender) {
                first = false;
                break;
            }
        }
        
        if (first) userProjectsSupported[msg.sender]++;
        
        emit TokenDonationReceived(_campaignId, msg.sender, _amount);
        emit DonationReceived(_campaignId, msg.sender, _amount);
    }
    
    function getCampaignTotalTokenDonations(uint256 _campaignId) external view returns (uint256) {
        return campaignTotalTokenDonations[_campaignId];
    }
    
    function getUserCampaignTokenDonation(uint256 _campaignId, address _user) external view returns (uint256) {
        return campaignTokenDonations[_campaignId][_user];
    }
    
    function getTokenContractAddress() external view returns (address) {
        return address(fundMeToken);
    }
    
    function getTokenInfo() external view returns (string memory, string memory, uint256) {
        return (fundMeToken.name(), fundMeToken.symbol(), fundMeToken.totalSupply());
    }
    
    function getPlatformStats() external view returns (uint256, uint256, uint256, uint256) {
        uint256 d = 0;
        uint256 t = 0;
        
        for (uint256 i = 0; i < nextCampaignId; i++) {
            d += campaignDonations[i].length;
            t += campaignTotalTokenDonations[i];
        }
        
        return (nextCampaignId, d, fundMeToken.totalSupply(), t);
    }
}
