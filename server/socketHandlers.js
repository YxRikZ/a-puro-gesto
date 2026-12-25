export function registerSocketHandlers(io, gameManager) {
  function emitRoomState(room) {
    const publicPlayerState = gameManager.getPublicState(room, { forHost: false });
    const hostState = gameManager.getPublicState(room, { forHost: true });

    // Send tailored state to host socket
    if (room.hostSocketId) {
      io.to(room.hostSocketId).emit('room:state', hostState);
    }

    // Send sanitized public state and private secret word ONLY to authorized player socket
    for (const player of room.players) {
      if (!player.socketId) continue;
      io.to(player.socketId).emit('room:state', publicPlayerState);
      const secret = gameManager.getSecretWordForPlayer(room, player.id);
      io.to(player.socketId).emit('turn:secret_word', secret);
    }
  }

  function emitFeedback(room, payload) {
    io.to(`room:${room.roomCode}`).emit('turn:feedback', payload);
  }

  const callbacks = {
    onStateChange: (room) => emitRoomState(room),
    onFeedback: (room, payload) => emitFeedback(room, payload),
  };

  function isHost(room, socket) {
    return room && room.hostSocketId === socket.id;
  }

  function isActivePlayer(room, socket) {
    if (!room || !room.currentTurn) return false;
    const p = room.players.find((pl) => pl.id === room.currentTurn.activePlayerId);
    return Boolean(p && p.socketId === socket.id);
  }

  io.on('connection', (socket) => {
    // --- HOST EVENTS ---
    socket.on('host:create_room', (payload = {}, ack) => {
      const room = gameManager.createRoom(socket.id, payload?.usedWords || []);
      socket.join(`room:${room.roomCode}`);
      const state = gameManager.getPublicState(room, { forHost: true });
      ack?.({
        ok: true,
        roomCode: room.roomCode,
        hostSecret: room.hostSecret,
        state,
      });
    });

    socket.on('host:rejoin_room', ({ roomCode, hostSecret } = {}, ack) => {
      const res = gameManager.rejoinHost(roomCode, hostSecret, socket.id);
      if (res.error) {
        ack?.({ ok: false, error: res.error });
        return;
      }
      socket.join(`room:${res.room.roomCode}`);
      const state = gameManager.getPublicState(res.room, { forHost: true });
      emitRoomState(res.room);
      ack?.({ ok: true, state });
    });

    socket.on('host:update_settings', ({ roomCode, settings } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!isHost(room, socket)) return;
      gameManager.updateSettings(room, settings);
      emitRoomState(room);
    });

    socket.on('host:update_team', ({ roomCode, teamId, name, color } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!isHost(room, socket)) return;
      gameManager.updateTeam(room, teamId, { name, color });
      emitRoomState(room);
    });

    socket.on('host:assign_team', ({ roomCode, playerId, teamId } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!isHost(room, socket)) return;
      gameManager.assignPlayerTeam(room, playerId, teamId);
      emitRoomState(room);
    });

    socket.on('host:balance_teams', ({ roomCode } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!isHost(room, socket)) return;
      gameManager.balanceTeams(room);
      emitRoomState(room);
    });

    socket.on('host:kick_player', ({ roomCode, playerId } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!isHost(room, socket)) return;
      const removed = gameManager.kickPlayer(room, playerId, callbacks);
      if (removed?.socketId) {
        io.to(removed.socketId).emit('room:kicked', {
          reason: 'El anfitrión te retiró de la sala.',
        });
      }
      emitRoomState(room);
    });

    socket.on('host:reset_used_words', ({ roomCode } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!isHost(room, socket)) return;
      gameManager.resetUsedWords(room);
      emitRoomState(room);
    });

    socket.on('host:start_game', ({ roomCode } = {}, ack) => {
      const room = gameManager.getRoom(roomCode);
      if (!isHost(room, socket)) {
        ack?.({ ok: false, error: 'Solo la pantalla principal puede iniciar la partida.' });
        return;
      }
      const res = gameManager.startGame(room, callbacks);
      if (res.error) {
        ack?.({ ok: false, error: res.error });
        return;
      }
      ack?.({ ok: true });
    });

    socket.on('host:play_again', ({ roomCode } = {}, ack) => {
      const room = gameManager.getRoom(roomCode);
      if (!isHost(room, socket)) return;
      const res = gameManager.startGame(room, callbacks);
      ack?.(res.error ? { ok: false, error: res.error } : { ok: true });
    });

    socket.on('host:return_lobby', ({ roomCode } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!isHost(room, socket)) return;
      gameManager.returnToLobby(room);
      emitRoomState(room);
    });

    // --- PLAYER EVENTS ---
    socket.on('player:join', ({ roomCode, name, avatar, joinMode } = {}, ack) => {
      const res = gameManager.addPlayer(roomCode, socket.id, { name, avatar, joinMode });
      if (res.error) {
        ack?.({ ok: false, error: res.error, inProgress: Boolean(res.inProgress) });
        return;
      }
      socket.join(`room:${res.room.roomCode}`);
      emitRoomState(res.room);
      ack?.({
        ok: true,
        playerId: res.player.id,
        roomCode: res.room.roomCode,
        state: gameManager.getPublicState(res.room, { forHost: false }),
      });
    });

    socket.on('player:rejoin', ({ roomCode, playerId } = {}, ack) => {
      const res = gameManager.rejoinPlayer(roomCode, playerId, socket.id);
      if (res.error) {
        ack?.({ ok: false, error: res.error });
        return;
      }
      socket.join(`room:${res.room.roomCode}`);
      emitRoomState(res.room);
      const secretWord = gameManager.getSecretWordForPlayer(res.room, res.player.id);
      ack?.({
        ok: true,
        playerId: res.player.id,
        roomCode: res.room.roomCode,
        state: gameManager.getPublicState(res.room, { forHost: false }),
        secretWord,
      });
    });

    socket.on('player:switch_team', ({ roomCode, teamId } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!room || room.phase !== 'lobby') return;
      const player = room.players.find((p) => p.socketId === socket.id);
      if (!player) return;
      gameManager.assignPlayerTeam(room, player.id, teamId);
      emitRoomState(room);
    });

    // --- SHARED CUSTOM WORDS ---
    socket.on('room:add_custom_word', ({ roomCode, word } = {}, ack) => {
      const room = gameManager.getRoom(roomCode);
      if (!room) {
        ack?.({ ok: false, error: 'Sala no encontrada.' });
        return;
      }
      const inRoom =
        isHost(room, socket) || room.players.some((p) => p.socketId === socket.id);
      if (!inRoom) {
        ack?.({ ok: false, error: 'Debes estar en la sala para agregar palabras.' });
        return;
      }
      const res = gameManager.addCustomWord(room, word);
      if (res.error) {
        ack?.({ ok: false, error: res.error });
        return;
      }
      emitRoomState(room);
      ack?.({ ok: true });
    });

    socket.on('room:remove_custom_word', ({ roomCode, word } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!isHost(room, socket)) return;
      gameManager.removeCustomWord(room, word);
      emitRoomState(room);
    });

    // --- TURN EVENTS ---
    socket.on('turn:ready', ({ roomCode } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!room) return;
      if (!isHost(room, socket) && !isActivePlayer(room, socket)) return;
      gameManager.confirmTurnReady(room, callbacks);
    });

    socket.on('turn:set_forehead_display', ({ roomCode, displayOn } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!room) return;
      if (!isHost(room, socket) && !isActivePlayer(room, socket)) return;
      gameManager.setTurnForeheadDisplay(room, displayOn);
      emitRoomState(room);
    });

    socket.on('turn:open_guesser_picker', ({ roomCode } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!room) return;
      if (!isHost(room, socket) && !isActivePlayer(room, socket)) return;
      gameManager.openGuesserSelection(room, callbacks);
    });

    socket.on('turn:cancel_guesser_picker', ({ roomCode } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!room) return;
      if (!isHost(room, socket) && !isActivePlayer(room, socket)) return;
      gameManager.cancelGuesserSelection(room, callbacks);
    });

    socket.on('turn:correct', ({ roomCode, guesserId } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!room) return;
      if (!isHost(room, socket) && !isActivePlayer(room, socket)) return;
      gameManager.markCorrect(room, guesserId ?? null, callbacks);
    });

    socket.on('turn:skip', ({ roomCode } = {}, ack) => {
      const room = gameManager.getRoom(roomCode);
      if (!room) return;
      if (!isHost(room, socket) && !isActivePlayer(room, socket)) return;
      const res = gameManager.markSkip(room, callbacks);
      if (res?.error) ack?.({ ok: false, error: res.error });
      else ack?.({ ok: true });
    });

    socket.on('turn:toggle_pause', ({ roomCode } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!isHost(room, socket)) return;
      gameManager.togglePause(room, callbacks);
    });

    socket.on('turn:skip_turn', ({ roomCode } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!isHost(room, socket)) return;
      gameManager.skipWholeTurn(room, callbacks);
    });

    socket.on('turn:next', ({ roomCode } = {}) => {
      const room = gameManager.getRoom(roomCode);
      if (!isHost(room, socket)) return;
      if (room.phase !== 'turn_summary') return;
      gameManager.prepareNextTurn(room, callbacks);
    });

    socket.on('disconnect', () => {
      const affected = gameManager.handleDisconnect(socket.id);
      for (const room of affected) {
        emitRoomState(room);
      }
    });
  });
}
