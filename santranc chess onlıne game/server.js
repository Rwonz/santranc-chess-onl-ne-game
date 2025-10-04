const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());
const server = http.createServer(app);

// WebSocket + Polling destekleyen Socket.IO
const io = socketIo(server, {
  cors: {
      origin: "*", // Production'da gerçek domain'i yaz
          methods: ["GET", "POST"]
            },
              transports: ['polling', 'websocket'], // Her ikisini destekle
                allowUpgrades: true, // WebSocket'e yükseltmeyi aç
                  pingTimeout: 60000,
                    pingInterval: 25000
                    });

                    // Sağlık testi endpoint'i (isteğe bağlı)
                    app.get('/healthcheck', (req, res) => {
                      res.status(200).send('OK');
                      });

                      // Oyun veri yapıları
                      let waitingPlayers = {};
                      let activeGames = {};

                      io.on('connection', (socket) => {
                        console.log(`Yeni bağlantı: ${socket.id}`);

                          socket.on('joinQueue', (data) => {
                              const { playerId, level = 1 } = data;

                                  if (!playerId) {
                                        socket.emit('error', 'Kullanıcı kimliği gereklidir');
                                              return;
                                                  }

                                                      socket.playerId = playerId;
                                                          socket.level = level;

                                                              const opponent = findOpponent(socket.id, level);
                                                                  if (opponent) {
                                                                        createGame(socket, opponent);
                                                                            } else {
                                                                                  waitingPlayers[socket.id] = { playerId, level };
                                                                                        socket.emit('queueUpdate', {
                                                                                                message: 'Rakip bekleniyor...',
                                                                                                        playersInQueue: Object.keys(waitingPlayers).length
                                                                                                              });
                                                                                                                    console.log(`${playerId} (Seviye ${level}) kuyruğa eklendi`);
                                                                                                                        }
                                                                                                                          });

                                                                                                                            socket.on('leaveQueue', () => {
                                                                                                                                if (waitingPlayers[socket.id]) {
                                                                                                                                      delete waitingPlayers[socket.id];
                                                                                                                                            socket.emit('leftQueue');
                                                                                                                                                  console.log(`${socket.playerId} kuyruktan ayrıldı`);
                                                                                                                                                      }
                                                                                                                                                        });

                                                                                                                                                          socket.on('makeMove', (data) => {
                                                                                                                                                              const { gameId, move } = data;
                                                                                                                                                                  const game = activeGames[gameId];

                                                                                                                                                                      if (game && game.players[socket.id]) {
                                                                                                                                                                            io.to(gameId).emit('moveMade', {
                                                                                                                                                                                    move,
                                                                                                                                                                                            currentTurn: game.currentTurn
                                                                                                                                                                                                  });
                                                                                                                                                                                                        game.currentTurn = game.currentTurn === 'white' ? 'black' : 'white';
                                                                                                                                                                                                            }
                                                                                                                                                                                                              });

                                                                                                                                                                                                                socket.on('disconnect', () => {
                                                                                                                                                                                                                    console.log(`Bağlantı kesildi: ${socket.id} (${socket.playerId || 'Misafir'})`);
                                                                                                                                                                                                                        if (waitingPlayers[socket.id]) delete waitingPlayers[socket.id];
                                                                                                                                                                                                                            endGame(socket.id);
                                                                                                                                                                                                                              });
                                                                                                                                                                                                                              });

                                                                                                                                                                                                                              function findOpponent(currentSocketId, level) {
                                                                                                                                                                                                                                return Object.keys(waitingPlayers).find(socketId =>
                                                                                                                                                                                                                                    socketId !== currentSocketId && waitingPlayers[socketId].level === level
                                                                                                                                                                                                                                      );
                                                                                                                                                                                                                                      }

                                                                                                                                                                                                                                      function createGame(player1Socket, opponentSocketId) {
                                                                                                                                                                                                                                        const gameId = `game-${Date.now()}`;
                                                                                                                                                                                                                                          const opponentData = waitingPlayers[opponentSocketId];
                                                                                                                                                                                                                                            const opponentSocket = io.sockets.sockets.get(opponentSocketId);

                                                                                                                                                                                                                                              activeGames[gameId] = {
                                                                                                                                                                                                                                                  players: {
                                                                                                                                                                                                                                                        [player1Socket.id]: {
                                                                                                                                                                                                                                                                playerId: player1Socket.playerId,
                                                                                                                                                                                                                                                                        color: 'white'
                                                                                                                                                                                                                                                                              },
                                                                                                                                                                                                                                                                                    [opponentSocketId]: {
                                                                                                                                                                                                                                                                                            playerId: opponentData.playerId,
                                                                                                                                                                                                                                                                                                    color: 'black'
                                                                                                                                                                                                                                                                                                          }
                                                                                                                                                                                                                                                                                                              },
                                                                                                                                                                                                                                                                                                                  board: initializeBoard(),
                                                                                                                                                                                                                                                                                                                      currentTurn: 'white'
                                                                                                                                                                                                                                                                                                                        };

                                                                                                                                                                                                                                                                                                                          player1Socket.emit('gameStart', {
                                                                                                                                                                                                                                                                                                                              gameId,
                                                                                                                                                                                                                                                                                                                                  players: activeGames[gameId].players,
                                                                                                                                                                                                                                                                                                                                      board: activeGames[gameId].board
                                                                                                                                                                                                                                                                                                                                        });

                                                                                                                                                                                                                                                                                                                                          opponentSocket.emit('gameStart', {
                                                                                                                                                                                                                                                                                                                                              gameId,
                                                                                                                                                                                                                                                                                                                                                  players: activeGames[gameId].players,
                                                                                                                                                                                                                                                                                                                                                      board: activeGames[gameId].board
                                                                                                                                                                                                                                                                                                                                                        });

                                                                                                                                                                                                                                                                                                                                                          delete waitingPlayers[opponentSocketId];
                                                                                                                                                                                                                                                                                                                                                            delete waitingPlayers[player1Socket.id];

                                                                                                                                                                                                                                                                                                                                                              console.log(`Oyun başladı: ${gameId}`);
                                                                                                                                                                                                                                                                                                                                                              }

                                                                                                                                                                                                                                                                                                                                                              function endGame(socketId) {
                                                                                                                                                                                                                                                                                                                                                                const gameEntry = Object.entries(activeGames).find(([_, game]) =>
                                                                                                                                                                                                                                                                                                                                                                    game.players[socketId]
                                                                                                                                                                                                                                                                                                                                                                      );

                                                                                                                                                                                                                                                                                                                                                                        if (gameEntry) {
                                                                                                                                                                                                                                                                                                                                                                            const [gameId, game] = gameEntry;
                                                                                                                                                                                                                                                                                                                                                                                const opponentId = Object.keys(game.players).find(id => id !== socketId);

                                                                                                                                                                                                                                                                                                                                                                                    if (opponentId) {
                                                                                                                                                                                                                                                                                                                                                                                          io.to(opponentId).emit('gameOver', 'Rakip bağlantısı kesildi');
                                                                                                                                                                                                                                                                                                                                                                                              }

                                                                                                                                                                                                                                                                                                                                                                                                  delete activeGames[gameId];
                                                                                                                                                                                                                                                                                                                                                                                                      console.log(`Oyun sonlandırıldı: ${gameId}`);
                                                                                                                                                                                                                                                                                                                                                                                                        }
                                                                                                                                                                                                                                                                                                                                                                                                        }

                                                                                                                                                                                                                                                                                                                                                                                                        function initializeBoard() {
                                                                                                                                                                                                                                                                                                                                                                                                          return [
                                                                                                                                                                                                                                                                                                                                                                                                              ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'],
                                                                                                                                                                                                                                                                                                                                                                                                                  ['p', 'p', 'p', 'p', 'p', 'p', 'p', 'p'],
                                                                                                                                                                                                                                                                                                                                                                                                                      ['', '', '', '', '', '', '', ''],
                                                                                                                                                                                                                                                                                                                                                                                                                          ['', '', '', '', '', '', '', ''],
                                                                                                                                                                                                                                                                                                                                                                                                                              ['', '', '', '', '', '', '', ''],
                                                                                                                                                                                                                                                                                                                                                                                                                                  ['', '', '', '', '', '', '', ''],
                                                                                                                                                                                                                                                                                                                                                                                                                                      ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
                                                                                                                                                                                                                                                                                                                                                                                                                                          ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R']
                                                                                                                                                                                                                                                                                                                                                                                                                                            ];
                                                                                                                                                                                                                                                                                                                                                                                                                                            }

                                                                                                                                                                                                                                                                                                                                                                                                                                            const PORT = process.env.PORT || 3000;
                                                                                                                                                                                                                                                                                                                                                                                                                                            server.listen(PORT, () => {
                                                                                                                                                                                                                                                                                                                                                                                                                                              console.log(`Sunucu ${PORT} portunda WebSocket ve Polling destekli çalışıyor`);
                                                                                                                                                                                                                                                                                                                                                                                                                                              });