// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

interface ITUSD8 {
    function transferFrom(address payer, address merchant, uint256 amount) external returns (bool);
}

contract InvoiceBook {
    address public constant token = 0x456569838f1d43009A91ebA4263147Afd7233483;
    struct Invoice {
        address merchant;
        uint128 amount;
        uint64 expiresAt;
        address payer;
        uint64 paidBlock;
    }
    mapping(bytes32 => Invoice) public invoices;
    event Opened(bytes32 indexed id, address indexed merchant, bytes32 indexed referenceHash, uint128 amount, uint64 expiresAt);
    event Settled(bytes32 indexed id, address indexed merchant, address indexed payer, uint128 amount);
    error InvalidInvoice();
    error AlreadyIssued();
    error AlreadyPaid();
    error Expired();
    error SelfPayment();
    error TransferFailed();

    function issue(bytes32 referenceHash, uint128 amount, uint64 expiresAt) external returns (bytes32 id) {
        if (referenceHash == bytes32(0) || amount == 0 || expiresAt <= block.timestamp) revert InvalidInvoice();
        id = keccak256(abi.encode(msg.sender, referenceHash));
        if (invoices[id].merchant != address(0)) revert AlreadyIssued();
        invoices[id] = Invoice(msg.sender, amount, expiresAt, address(0), 0);
        emit Opened(id, msg.sender, referenceHash, amount, expiresAt);
    }

    function pay(bytes32 id) external {
        Invoice storage invoice = invoices[id];
        if (invoice.merchant == address(0)) revert InvalidInvoice();
        if (invoice.payer != address(0)) revert AlreadyPaid();
        if (block.timestamp >= invoice.expiresAt) revert Expired();
        if (msg.sender == invoice.merchant) revert SelfPayment();
        invoice.payer = msg.sender;
        invoice.paidBlock = uint64(block.number);
        if (!ITUSD8(token).transferFrom(msg.sender, invoice.merchant, invoice.amount)) revert TransferFailed();
        emit Settled(id, invoice.merchant, msg.sender, invoice.amount);
    }
}
