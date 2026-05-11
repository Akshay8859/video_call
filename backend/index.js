const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const app = express();
app.use(cors());

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*"
  },
});

io.on("connection", (socket) => {
  console.log("user connected",socket.id)
  socket.on("join-room", ({ roomId }) => {
  socket.join(roomId);

  const clients = io.sockets.adapter.rooms.get(roomId);

  if (clients.size === 1) {
    socket.emit("role", "initiator"); // first user
  } else if (clients.size>=2) {
    socket.emit("role", "receiver"); // second user
    socket.to(roomId).emit("ready");
  }
});

  socket.on("offer", ({ roomId, offer }) => {
    socket.to(roomId).emit("offer", offer);
  });

  socket.on("answer", ({ roomId, answer }) => {
    socket.to(roomId).emit("answer", answer);
  });

  socket.on("candidate", ({ roomId, candidate }) => {
    socket.to(roomId).emit("candidate", candidate);
  });

});

server.listen(3005,  () => console.log("Server running on port 3005"));