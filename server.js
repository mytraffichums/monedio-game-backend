require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { createWalletClient, createPublicClient, http, parseEther } = require('viem');
const axios = require('axios');
const { privateKeyToAccount } = require('viem/accounts');
const { monadTestnet } = require('viem/chains');

const app = express();
const PORT = process.env.PORT || 3001;

// Security middleware
app.use(helmet());
app.use(cors({
  origin: ['https://your-railway-app.railway.app', 'https://yourusername.github.io', 'http://localhost:3000', 'http://127.0.0.1:5500'],
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use(limiter);

// Body parsing
app.use(express.json());

// Environment variables validation
const requiredEnvVars = ['PRIVATE_KEY', 'CONTRACT_ADDRESS'];
for (const envVar of requiredEnvVars) {
  if (!process.env[envVar]) {
    console.error(`Missing required environment variable: ${envVar}`);
    process.exit(1);
  }
}

// Blockchain setup
const account = privateKeyToAccount(process.env.PRIVATE_KEY);
const monadGamesIdAccount = process.env.MONAD_GAMES_ID_PRIVATE_KEY ? privateKeyToAccount(process.env.MONAD_GAMES_ID_PRIVATE_KEY) : null;

console.log(`teeest`, monadTestnet);
const publicClient = createPublicClient({
  chain: monadTestnet,
  transport: http(monadTestnet.rpcUrls.default.http[0])
});

const walletClient = createWalletClient({
  account,
  chain: monadTestnet,
  transport: http()
});

// Monad Games ID wallet client
const monadGamesIdWalletClient = monadGamesIdAccount ? createWalletClient({
  account: monadGamesIdAccount,
  chain: monadTestnet,
  transport: http()
}) : null;

// Monad Games ID contract ABI
const MONAD_GAMES_ID_ABI = [
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "_game",
        "type": "address"
      },
      {
        "internalType": "string",
        "name": "_name",
        "type": "string"
      },
      {
        "internalType": "string",
        "name": "_image",
        "type": "string"
      },
      {
        "internalType": "string",
        "name": "_url",
        "type": "string"
      }
    ],
    "name": "registerGame",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "_player",
        "type": "address"
      },
      {
        "internalType": "uint256",
        "name": "_scoreAmount",
        "type": "uint256"
      },
      {
        "internalType": "uint256",
        "name": "_transactionAmount",
        "type": "uint256"
      }
    ],
    "name": "updatePlayerData",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  }
];

const MONAD_GAMES_ID_CONTRACT_ADDRESS = process.env.MONAD_GAMES_ID_CONTRACT || '0xceCBFF203C8B6044F52CE23D914A1bfD997541A4';

// Smart contract ABI (complete ABI)
const CONTRACT_ABI = [
  {
    "inputs": [],
    "stateMutability": "nonpayable",
    "type": "constructor"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "string",
        "name": "sessionId",
        "type": "string"
      },
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "roundNumber",
        "type": "uint256"
      },
      {
        "indexed": false,
        "internalType": "uint256",
        "name": "playerCount",
        "type": "uint256"
      }
    ],
    "name": "RoundSubmitted",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "string",
        "name": "sessionId",
        "type": "string"
      },
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "roundNumber",
        "type": "uint256"
      },
      {
        "indexed": false,
        "internalType": "string",
        "name": "playerId",
        "type": "string"
      },
      {
        "indexed": false,
        "internalType": "uint256",
        "name": "score",
        "type": "uint256"
      }
    ],
    "name": "ScoreRecorded",
    "type": "event"
  },
  {
    "inputs": [
      {
        "internalType": "string",
        "name": "sessionId",
        "type": "string"
      },
      {
        "internalType": "uint256",
        "name": "roundNumber",
        "type": "uint256"
      },
      {
        "internalType": "string",
        "name": "playerId",
        "type": "string"
      }
    ],
    "name": "getPlayerScore",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "",
        "type": "uint256"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "string",
        "name": "sessionId",
        "type": "string"
      },
      {
        "internalType": "uint256",
        "name": "roundNumber",
        "type": "uint256"
      }
    ],
    "name": "getRoundScores",
    "outputs": [
      {
        "components": [
          {
            "internalType": "uint256",
            "name": "roundNumber",
            "type": "uint256"
          },
          {
            "internalType": "string",
            "name": "playerId",
            "type": "string"
          },
          {
            "internalType": "uint256",
            "name": "score",
            "type": "uint256"
          },
          {
            "internalType": "uint256",
            "name": "timestamp",
            "type": "uint256"
          },
          {
            "internalType": "string",
            "name": "sessionId",
            "type": "string"
          }
        ],
        "internalType": "struct GameScores.RoundScore[]",
        "name": "",
        "type": "tuple[]"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "owner",
    "outputs": [
      {
        "internalType": "address",
        "name": "",
        "type": "address"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "string",
        "name": "",
        "type": "string"
      },
      {
        "internalType": "uint256",
        "name": "",
        "type": "uint256"
      },
      {
        "internalType": "uint256",
        "name": "",
        "type": "uint256"
      }
    ],
    "name": "roundScores",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "roundNumber",
        "type": "uint256"
      },
      {
        "internalType": "string",
        "name": "playerId",
        "type": "string"
      },
      {
        "internalType": "uint256",
        "name": "score",
        "type": "uint256"
      },
      {
        "internalType": "uint256",
        "name": "timestamp",
        "type": "uint256"
      },
      {
        "internalType": "string",
        "name": "sessionId",
        "type": "string"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "string",
        "name": "sessionId",
        "type": "string"
      },
      {
        "internalType": "uint256",
        "name": "roundNumber",
        "type": "uint256"
      },
      {
        "internalType": "string[]",
        "name": "playerIds",
        "type": "string[]"
      },
      {
        "internalType": "uint256[]",
        "name": "scores",
        "type": "uint256[]"
      }
    ],
    "name": "submitRoundScores",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "newOwner",
        "type": "address"
      }
    ],
    "name": "transferOwnership",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  }
];

// Validation functions
function validateScoreSubmission(data) {
  const { sessionId, roundNumber, scores } = data;
  
  if (!sessionId || typeof sessionId !== 'string') {
    return { valid: false, error: 'Invalid sessionId' };
  }
  
  if (!roundNumber || typeof roundNumber !== 'number' || roundNumber < 1) {
    return { valid: false, error: 'Invalid roundNumber' };
  }
  
  if (!Array.isArray(scores) || scores.length === 0) {
    return { valid: false, error: 'Scores must be a non-empty array' };
  }
  
  for (const score of scores) {
    if (!score.playerId || typeof score.playerId !== 'string') {
      return { valid: false, error: 'Invalid playerId in scores' };
    }
    
    if (typeof score.score !== 'number' || score.score < 0) {
      return { valid: false, error: 'Invalid score value' };
    }
  }
  
  return { valid: true };
}

// Routes
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

app.post('/api/submit-scores', async (req, res) => {
  try {
    console.log('Received score submission:', req.body);
    
    // Validate request
    const validation = validateScoreSubmission(req.body);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }
    
    const { sessionId, roundNumber, scores, gameValidationToken, monadGamesIdPlayers } = req.body;
    
    // Optional: Add additional validation logic here
    // For example, verify gameValidationToken if you implement it
    
    // Prepare contract parameters
    const playerIds = scores.map(s => s.playerId);
    const scoreValues = scores.map(s => BigInt(Math.floor(s.score)));
    
    console.log('Submitting to contract:', {
      sessionId,
      roundNumber: BigInt(roundNumber),
      playerIds,
      scoreValues
    });
    
    // Submit to smart contract
    const hash = await walletClient.writeContract({
      address: process.env.CONTRACT_ADDRESS,
      abi: CONTRACT_ABI,
      functionName: 'submitRoundScores',
      args: [sessionId, BigInt(roundNumber), playerIds, scoreValues]
    });
    
    console.log('Transaction submitted:', hash);
    
    // Wait for transaction confirmation
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    
    console.log('Transaction confirmed:', receipt);

    // Also submit to Monad Games ID if players have wallet addresses
    let monadGamesIdResults = [];
    if (monadGamesIdPlayers && Array.isArray(monadGamesIdPlayers) && monadGamesIdPlayers.length > 0) {
      console.log('Submitting to Monad Games ID for players:', monadGamesIdPlayers);
      
      // Group players by wallet address and sum their scores
      const walletScores = new Map();
      
      for (const player of monadGamesIdPlayers) {
        if (player.walletAddress && player.score) {
          const existing = walletScores.get(player.walletAddress) || { score: 0, transactions: 0 };
          existing.score += Math.floor(player.score);
          existing.transactions += 1;
          walletScores.set(player.walletAddress, existing);
        }
      }
      
      // Submit each wallet's aggregated data
      for (const [walletAddress, data] of walletScores) {
        try {
          const monadResult = await submitToMonadGamesId(
            walletAddress,
            data.score,
            data.transactions
          );
          if (monadResult) {
            monadGamesIdResults.push({
              walletAddress,
              scoreAmount: data.score,
              transactionAmount: data.transactions,
              ...monadResult
            });
          }
        } catch (error) {
          console.error(`Failed to submit to Monad Games ID for ${walletAddress}:`, error);
          // Continue with other players even if one fails
          monadGamesIdResults.push({
            walletAddress,
            error: error.message,
            scoreAmount: data.score,
            transactionAmount: data.transactions
          });
        }
      }
    }
    
    res.json({
      success: true,
      transactionHash: hash,
      blockNumber: receipt.blockNumber.toString(),
      gasUsed: receipt.gasUsed.toString(),
      submittedAt: new Date().toISOString(),
      playerCount: scores.length,
      monadGamesIdResults: monadGamesIdResults.length > 0 ? monadGamesIdResults : undefined
    });
    
  } catch (error) {
    console.error('Error submitting scores:', error);
    
    let errorMessage = 'Failed to submit scores';
    let statusCode = 500;
    
    if (error.message.includes('insufficient funds')) {
      errorMessage = 'Insufficient funds for transaction';
    } else if (error.message.includes('Only owner can submit')) {
      errorMessage = 'Unauthorized to submit scores';
      statusCode = 403;
    } else if (error.message.includes('execution reverted')) {
      errorMessage = 'Smart contract execution failed';
    }
    
    res.status(statusCode).json({
      error: errorMessage,
      details: error.message
    });
  }
});

app.get('/api/scores/:sessionId/:roundNumber', async (req, res) => {
  try {
    const { sessionId, roundNumber } = req.params;
    
    const scores = await publicClient.readContract({
      address: process.env.CONTRACT_ADDRESS,
      abi: CONTRACT_ABI,
      functionName: 'getRoundScores',
      args: [sessionId, BigInt(roundNumber)]
    });
    
    // Format the response
    const formattedScores = scores.map(score => ({
      playerId: score.playerId,
      score: Number(score.score),
      timestamp: Number(score.timestamp),
      roundNumber: Number(score.roundNumber)
    })).sort((a, b) => b.score - a.score); // Sort by score descending
    
    res.json({
      sessionId,
      roundNumber: parseInt(roundNumber),
      scores: formattedScores
    });
    
  } catch (error) {
    console.error('Error retrieving scores:', error);
    res.status(500).json({
      error: 'Failed to retrieve scores',
      details: error.message
    });
  }
});

// New endpoint for getting scores with session top score
app.get('/api/get-scores', async (req, res) => {
  try {
    const { sessionId, roundNumber } = req.query;
    
    if (!sessionId || !roundNumber) {
      return res.status(400).json({
        error: 'sessionId and roundNumber query parameters are required'
      });
    }
    
    console.log(`Fetching scores for session ${sessionId}, round ${roundNumber}`);
    
    // Get current round scores
    const currentRoundScores = await publicClient.readContract({
      address: process.env.CONTRACT_ADDRESS,
      abi: CONTRACT_ABI,
      functionName: 'getRoundScores',
      args: [sessionId, BigInt(roundNumber)]
    });
    
    // Format current round scores
    const formattedRoundScores = currentRoundScores.map(score => ({
      playerId: score.playerId,
      score: Number(score.score),
      timestamp: Number(score.timestamp),
      roundNumber: Number(score.roundNumber)
    })).sort((a, b) => b.score - a.score);
    
    // Calculate session top score by fetching all rounds for this session
    const playerTotals = new Map();
    const maxRoundToCheck = Math.max(10, parseInt(roundNumber)); // Check up to current round or 10, whichever is higher
    
    for (let round = 1; round <= maxRoundToCheck; round++) {
      try {
        const roundScores = await publicClient.readContract({
          address: process.env.CONTRACT_ADDRESS,
          abi: CONTRACT_ABI,
          functionName: 'getRoundScores',
          args: [sessionId, BigInt(round)]
        });
        
        roundScores.forEach(score => {
          const playerId = score.playerId;
          const scoreValue = Number(score.score);
          
          if (!playerTotals.has(playerId)) {
            playerTotals.set(playerId, {
              playerId: playerId,
              totalScore: 0,
              roundCount: 0
            });
          }
          
          const playerData = playerTotals.get(playerId);
          playerData.totalScore += scoreValue;
          playerData.roundCount += 1;
          playerTotals.set(playerId, playerData);
        });
      } catch (roundError) {
        // Round doesn't exist yet or error fetching - skip it
        if (round > parseInt(roundNumber)) {
          break; // Stop if we've gone beyond current round
        }
      }
    }
    
    // Find session top score
    let sessionTopScore = null;
    let highestTotal = 0;
    
    for (const [playerId, data] of playerTotals) {
      if (data.totalScore > highestTotal) {
        highestTotal = data.totalScore;
        sessionTopScore = {
          playerId: data.playerId,
          totalScore: data.totalScore,
          roundCount: data.roundCount
        };
      }
    }
    
    console.log(`Found ${formattedRoundScores.length} scores for round ${roundNumber}`);
    console.log(`Session top score:`, sessionTopScore);
    
    res.json({
      sessionId,
      roundNumber: parseInt(roundNumber),
      roundScores: formattedRoundScores,
      sessionTopScore: sessionTopScore,
      retrievedAt: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('Error retrieving scores:', error);
    res.status(500).json({
      error: 'Failed to retrieve scores from blockchain',
      details: error.message
    });
  }
});

// Helper function to submit scores to Monad Games ID
async function submitToMonadGamesId(playerAddress, scoreAmount, transactionAmount) {
  if (!monadGamesIdWalletClient) {
    console.warn('Monad Games ID wallet not configured, skipping submission');
    return null;
  }

  try {
    console.log('Submitting to Monad Games ID:', {
      player: playerAddress,
      scoreAmount,
      transactionAmount
    });

    const hash = await monadGamesIdWalletClient.writeContract({
      address: MONAD_GAMES_ID_CONTRACT_ADDRESS,
      abi: MONAD_GAMES_ID_ABI,
      functionName: 'updatePlayerData',
      args: [playerAddress, BigInt(scoreAmount), BigInt(transactionAmount)]
    });

    console.log('Monad Games ID transaction submitted:', hash);
    
    // Wait for confirmation
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    console.log('Monad Games ID transaction confirmed:', receipt);

    return {
      transactionHash: hash,
      blockNumber: receipt.blockNumber.toString(),
      gasUsed: receipt.gasUsed.toString()
    };
  } catch (error) {
    console.error('Error submitting to Monad Games ID:', error);
    throw error;
  }
}

// Monad Games ID endpoints

// Get username for a wallet address
app.get('/api/monad-games-id/username/:walletAddress', async (req, res) => {
  try {
    const { walletAddress } = req.params;
    
    if (!walletAddress || !/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
      return res.status(400).json({ error: 'Invalid wallet address' });
    }

    console.log(`Looking up username for wallet: ${walletAddress}`);
    
    const response = await axios.get(`https://monad-games-id-site.vercel.app/api/check-wallet?wallet=${walletAddress}`, {
      timeout: 10000
    });

    res.json(response.data);
  } catch (error) {
    console.error('Error fetching username:', error);
    
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return res.status(504).json({ error: 'Username service timeout' });
    }
    
    res.status(500).json({
      error: 'Failed to fetch username',
      details: error.response?.data || error.message
    });
  }
});

// Verify player has Monad Games ID and return username
app.post('/api/monad-games-id/verify-player', async (req, res) => {
  try {
    const { walletAddress } = req.body;
    
    if (!walletAddress || !/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
      return res.status(400).json({ error: 'Invalid wallet address' });
    }

    console.log(`Verifying player: ${walletAddress}`);
    
    const response = await axios.get(`https://monad-games-id-site.vercel.app/api/check-wallet?wallet=${walletAddress}`, {
      timeout: 10000
    });

    const userData = response.data;
    
    if (!userData.hasUsername) {
      return res.json({
        verified: false,
        hasUsername: false,
        registrationUrl: 'https://monad-games-id-site.vercel.app/',
        message: 'Player needs to register a username with Monad Games ID'
      });
    }

    res.json({
      verified: true,
      hasUsername: true,
      username: userData.user.username,
      walletAddress: userData.user.walletAddress,
      userId: userData.user.id
    });
  } catch (error) {
    console.error('Error verifying player:', error);
    
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return res.status(504).json({ error: 'Verification service timeout' });
    }
    
    res.status(500).json({
      error: 'Failed to verify player',
      details: error.response?.data || error.message
    });
  }
});

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(PORT, () => {
  console.log(`Backend server running on port ${PORT}`);
  console.log(`Contract address: ${process.env.CONTRACT_ADDRESS}`);
  console.log(`Owner address: ${account.address}`);
});

// Export app for testing
module.exports = app; 