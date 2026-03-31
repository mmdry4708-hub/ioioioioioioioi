const { Client, GatewayIntentBits } = require("discord.js");
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus } = require("@discordjs/voice");
const ytdl = require("ytdl-core");
const ytSearch = require("yt-search");

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

const queue = new Map();

client.on("ready", () => {
    console.log(`${client.user.tag} is online!`);
});

client.on("messageCreate", async message => {
    if (!message.guild || message.author.bot) return;

    const serverQueue = queue.get(message.guild.id);

    // ▶️ Play (!p or -p)
    if (message.content.startsWith("!p") || message.content.startsWith("-p")) {

        if (!message.member.voice.channel) {
            return message.reply("Join a voice channel first!");
        }

        const args = message.content.slice(2).trim().split(" ");
        if (!args.join(" ")) return message.reply("Provide a song name or URL!");

        let songUrl = args.join(" ");
        let songInfo;

        if (ytdl.validateURL(songUrl)) {
            songInfo = await ytdl.getInfo(songUrl);
        } else {
            const result = await ytSearch(songUrl);
            if (!result.videos.length) return message.reply("No results found!");
            songUrl = result.videos[0].url;
            songInfo = await ytdl.getInfo(songUrl);
        }

        const song = {
            title: songInfo.videoDetails.title,
            url: songUrl
        };

        if (!serverQueue) {
            const queueContruct = {
                voiceChannel: message.member.voice.channel,
                connection: null,
                player: createAudioPlayer(),
                songs: [],
                loop: false
            };

            queueContruct.songs.push(song);
            queue.set(message.guild.id, queueContruct);

            try {
                const connection = joinVoiceChannel({
                    channelId: message.member.voice.channel.id,
                    guildId: message.guild.id,
                    adapterCreator: message.guild.voiceAdapterCreator
                });

                queueContruct.connection = connection;
                playSong(message.guild, queueContruct.songs[0]);

            } catch (err) {
                console.error(err);
                queue.delete(message.guild.id);
                message.reply("Error playing the song!");
            }

        } else {
            serverQueue.songs.push(song);
            message.channel.send(`Added **${song.title}** to queue`);
        }
    }

    // ⏭ Skip (!s)
    else if (message.content === "!s") {
        if (!serverQueue) return message.reply("No songs are playing");
        serverQueue.player.stop();
        message.channel.send("Skipped the song");
    }

    // 🔁 Loop (!r)
    else if (message.content === "!r") {
        if (!serverQueue) return message.reply("No songs are playing");
        serverQueue.loop = !serverQueue.loop;
        message.channel.send(`Loop is now ${serverQueue.loop ? "ON ✅" : "OFF ❌"}`);
    }
});

function playSong(guild, song) {
    const serverQueue = queue.get(guild.id);

    if (!song) {
        serverQueue.connection.destroy();
        queue.delete(guild.id);
        return;
    }

    const stream = ytdl(song.url, { filter: "audioonly" });
    const resource = createAudioResource(stream);

    serverQueue.player.play(resource);
    serverQueue.connection.subscribe(serverQueue.player);

    serverQueue.player.once(AudioPlayerStatus.Idle, () => {
        if (serverQueue.loop) {
            playSong(guild, serverQueue.songs[0]);
        } else {
            serverQueue.songs.shift();
            playSong(guild, serverQueue.songs[0]);
        }
    });
}

client.login(process.env.TOKEN);