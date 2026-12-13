// Music tab for Telegram: proposed MTProto additions (sketch).
//
// Constructor ids are left for the schema tooling to compute (CRC32 of each line).
// Everything else reuses existing types: Document with documentAttributeAudio for
// songs, InputPeer/InputUser, Updates, Reaction, privacy rules, and the existing
// upload methods. Browsing a chat's music already works through messages.search
// with inputMessagesFilterMusic, so no new method is needed for that.
// See docs/ARCHITECTURE.md sections 4 to 7 for the model behind these types.

---types---

// ---------------------------------------------------------------- songs

// Where a library song came from. Songs from chats reference the original
// message, so nothing is uploaded twice and file references can be refreshed.
musicTrackSourceMessage peer:Peer msg_id:int = MusicTrackSource;
musicTrackSourceUpload = MusicTrackSource;

musicTrack id:long document:Document source:MusicTrackSource added_by:long date:int = MusicTrack;

inputMusicTrackMessage peer:InputPeer msg_id:int = InputMusicTrack;
inputMusicTrackLibrary id:long = InputMusicTrack;

// ---------------------------------------------------------------- playlists

// rank: fractional index (base-62 string). Order = sort by rank, then by id.
musicPlaylistItem id:long track:MusicTrack rank:string added_by:long date:int = MusicPlaylistItem;

musicPlaylist flags:# members_can_edit:flags.0?true id:long access_hash:long title:string emoji:string colors:Vector<int> owner_id:long members:Vector<long> linked_chat:flags.1?Peer items_count:int duration:int version:int date:int = MusicPlaylist;

inputMusicPlaylist id:long access_hash:long = InputMusicPlaylist;

// ---------------------------------------------------------------- Listening Together

// The session clock: item_id was at `position` seconds at `server_time`.
// Clients derive the current position from it (sessionPositionAt in collab.js).
musicSessionClock item_id:long position:double playing:Bool server_time:double = MusicSessionClock;

musicSession playlist_id:long listeners:Vector<long> clock:MusicSessionClock = MusicSession;

// ---------------------------------------------------------------- results

music.library tracks:Vector<MusicTrack> count:int users:Vector<User> chats:Vector<Chat> hash:long = music.Library;
music.libraryNotModified = music.Library;

music.importedTracks tracks:Vector<MusicTrack> added:Vector<long> = music.ImportedTracks;

music.playlists playlists:Vector<MusicPlaylist> sessions:Vector<MusicSession> users:Vector<User> chats:Vector<Chat> hash:long = music.Playlists;
music.playlistsNotModified = music.Playlists;

music.playlistItems items:Vector<MusicPlaylistItem> count:int version:int users:Vector<User> chats:Vector<Chat> = music.PlaylistItems;

music.exportedInvite link:string = music.ExportedInvite;

// ---------------------------------------------------------------- privacy

// "Who can add me to playlists": Everybody, My contacts, Nobody (plus exceptions).
inputPrivacyKeyMusicInvites = InputPrivacyKey;
privacyKeyMusicInvites = PrivacyKey;

// ---------------------------------------------------------------- service messages in a linked group

messageActionMusicPlaylistLinked playlist_id:long title:string = MessageAction;
messageActionMusicTracksAdded playlist_id:long count:int = MessageAction;
messageActionMusicSessionStarted playlist_id:long = MessageAction;

// ---------------------------------------------------------------- updates

updateMusicPlaylist playlist:MusicPlaylist = Update;
updateMusicPlaylistDeleted playlist_id:long = Update;
// Incremental changes; `version` lets a client detect a gap and refetch.
updateMusicPlaylistItems playlist_id:long added:Vector<MusicPlaylistItem> moved:Vector<MusicPlaylistItem> removed:Vector<long> version:int = Update;
updateMusicSession session:MusicSession = Update;
// Ephemeral: delivered to current listeners only, never stored.
updateMusicReaction playlist_id:long user_id:long reaction:Reaction = Update;

---functions---

// ---------------------------------------------------------------- library

music.getLibrary offset:int limit:int hash:long = music.Library;
// Import songs from chats or Saved Messages; optionally add them to a playlist too.
music.importTracks flags:# tracks:Vector<InputMusicTrack> playlist:flags.0?InputMusicPlaylist = music.ImportedTracks;
// A file from the phone, uploaded first with upload.saveFilePart / upload.saveBigFilePart.
music.uploadTrack flags:# file:InputFile thumb:flags.0?InputFile attributes:Vector<DocumentAttribute> = MusicTrack;
music.removeFromLibrary ids:Vector<long> = Bool;

// ---------------------------------------------------------------- playlists

music.getPlaylists hash:long = music.Playlists;
music.getPlaylistItems playlist:InputMusicPlaylist offset:int limit:int = music.PlaylistItems;
music.createPlaylist flags:# create_chat:flags.0?true members_can_edit:flags.1?true title:string emoji:string colors:Vector<int> users:Vector<InputUser> tracks:Vector<InputMusicTrack> = Updates;
music.editPlaylist flags:# playlist:InputMusicPlaylist title:flags.0?string emoji:flags.1?string colors:flags.2?Vector<int> members_can_edit:flags.3?Bool = Updates;
music.deletePlaylist playlist:InputMusicPlaylist = Updates;

music.addTracks playlist:InputMusicPlaylist tracks:Vector<InputMusicTrack> = Updates;
music.removeTracks playlist:InputMusicPlaylist item_ids:Vector<long> = Updates;
// The client computes the new rank between the item's new neighbours, so a
// move never rewrites other items and concurrent moves cannot conflict.
music.moveTrack playlist:InputMusicPlaylist item_id:long rank:string = Updates;

// ---------------------------------------------------------------- members and the linked group

// Users whose privacy rule blocks the add come back in the error; the client offers an invite link.
music.inviteMembers playlist:InputMusicPlaylist users:Vector<InputUser> = Updates;
music.exportInvite playlist:InputMusicPlaylist = music.ExportedInvite;
music.joinByInvite hash:string = Updates;
music.removeMember playlist:InputMusicPlaylist user_id:InputUser = Updates;
music.leavePlaylist playlist:InputMusicPlaylist = Updates;
// Without `peer` a new group is created with the playlist's members.
music.linkChat flags:# playlist:InputMusicPlaylist peer:flags.0?InputPeer = Updates;
music.unlinkChat playlist:InputMusicPlaylist = Updates;

// ---------------------------------------------------------------- Listening Together

music.joinSession playlist:InputMusicPlaylist = MusicSession;
music.leaveSession playlist:InputMusicPlaylist = Bool;
// Play, pause, seek or skip: any listener writes a new clock (last writer wins by server time).
music.setPlaybackState playlist:InputMusicPlaylist item_id:long position:double playing:Bool = MusicSessionClock;
music.sendReaction playlist:InputMusicPlaylist reaction:Reaction = Bool;
