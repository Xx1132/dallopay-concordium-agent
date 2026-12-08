// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @title DalloPay Test Settlement Dollar (tDUSD)
/// @notice A Base Sepolia test token with no value. It exists so the DalloPay Trusted Payment Agent can
/// settle a Concordium payment on Base with a real transaction: only DalloPay's settlement treasury
/// account can create tDUSD, only inside settle(), and each settlement memo (which names the Concordium
/// transaction) can be used once. So the chain itself refuses a second settlement of the same payment.
contract DalloTestSettlementDollar {
    string public constant name = "DalloPay Test Settlement Dollar";
    string public constant symbol = "tDUSD";
    uint8 public constant decimals = 6;

    /// The only account that may settle (DalloPay's ERC-4337 settlement treasury).
    address public immutable treasury;

    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    /// keccak256(memo) => already settled
    mapping(bytes32 => bool) public settled;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);
    event Settlement(address indexed merchant, bytes32 indexed memoHash, uint256 amount, string memo);

    error OnlyTreasury();
    error AlreadySettled();
    error ZeroMerchant();
    error InsufficientBalance();
    error InsufficientAllowance();

    constructor(address treasury_) {
        treasury = treasury_;
    }

    /// Credit `amount` tDUSD to `merchant` for the payment named in `memo`. Once per memo.
    function settle(address merchant, uint256 amount, string calldata memo) external {
        if (msg.sender != treasury) revert OnlyTreasury();
        if (merchant == address(0)) revert ZeroMerchant();
        bytes32 memoHash = keccak256(bytes(memo));
        if (settled[memoHash]) revert AlreadySettled();
        settled[memoHash] = true;
        totalSupply += amount;
        balanceOf[merchant] += amount;
        emit Transfer(address(0), merchant, amount);
        emit Settlement(merchant, memoHash, amount, memo);
    }

    function transfer(address to, uint256 value) external returns (bool) {
        _move(msg.sender, to, value);
        return true;
    }

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        if (allowed != type(uint256).max) {
            if (allowed < value) revert InsufficientAllowance();
            allowance[from][msg.sender] = allowed - value;
        }
        _move(from, to, value);
        return true;
    }

    function _move(address from, address to, uint256 value) private {
        if (balanceOf[from] < value) revert InsufficientBalance();
        balanceOf[from] -= value;
        balanceOf[to] += value;
        emit Transfer(from, to, value);
    }
}
