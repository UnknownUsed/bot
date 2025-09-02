require('dotenv').config();
const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');
const { status } = require('minecraft-server-util');

const TOKEN = process.env.TOKEN;
const CHANNEL_ID = process.env.CHANNEL_ID;
const ALERT_ROLE_ID = process.env.ALERT_ROLE_ID; // role to ping when server offline

// ✅ Your Atrian servers
const SERVERS = [
    { name: "Atrian Proxy", ip: "par-dc1.core.altr.cc", port: 25415 },
    { name: "Atrian Lobby", ip: "de-fsn6.altare.cv", port: 25024 },
    { name: "Atrian Survival", ip: "gb-lon1.altare.cv", port: 25131 }
];

const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]
});

// Track which servers are already pinged
let offlineNotified = new Set();

// Function to check all servers and build a single embed
async function buildStatusEmbed() {
    let fields = [];
    let newlyOffline = [];
    let newlyOnline = [];

    for (const server of SERVERS) {
        try {
            const result = await status(server.ip, server.port, { timeout: 5000 });

            fields.push({
                name: `<a:tick:1408819260175945921> ${server.name}`,
                value: `👥 **Players:** ${result.players.online}/${result.players.max}\n🛠 **Version:** ${result.version.name}`,
                inline: false
            });

            // If it was offline before but now online → clear notification
            if (offlineNotified.has(server.name)) {
                offlineNotified.delete(server.name);
                newlyOnline.push(server.name);
            }
        } catch {
            fields.push({
                name: `<a:deny:1412043330245890089> ${server.name}`,
                value: `⚠️ **OFFLINE or unreachable**`,
                inline: false
            });

            // If first time offline → mark and notify
            if (!offlineNotified.has(server.name)) {
                offlineNotified.add(server.name);
                newlyOffline.push(server.name);
            }
        }
    }

    const embed = new EmbedBuilder()
        .setTitle("🌐 Atrian Network Server Status")
        .setColor(offlineNotified.size > 0 ? 0xED4245 : 0x57F287) // red if any offline
        .addFields(fields)
        .setTimestamp();

    return { embed, newlyOffline, newlyOnline };
}

client.once("ready", async () => {
    console.log(`✅ Logged in as ${client.user.tag}`);
    const channel = await client.channels.fetch(CHANNEL_ID);

    let statusMessage;

    async function updateStatus() {
        const { embed, newlyOffline, newlyOnline } = await buildStatusEmbed();

        if (!statusMessage) {
            // First time: send the message
            statusMessage = await channel.send({ embeds: [embed] });
        } else {
            // Edit the same message
            await statusMessage.edit({ embeds: [embed] });
        }

        // Notify role only for newly offline servers
        if (newlyOffline.length > 0) {
            const alertMsg = await channel.send(`<@&${ALERT_ROLE_ID}> ⚠️ Offline: ${newlyOffline.join(", ")}`);
            setTimeout(() => alertMsg.delete().catch(() => {}), 10000); // auto-delete after 10s
        }

        // Announce when servers come back online
        if (newlyOnline.length > 0) {
            const alertMsg = await channel.send(`✅ Back Online: ${newlyOnline.join(", ")}`);
            setTimeout(() => alertMsg.delete().catch(() => {}), 10000); // auto-delete after 10s
        }
    }

    // Run immediately
    await updateStatus();

    // Then every 30 seconds
    setInterval(updateStatus, 30 * 1000);
});

client.login(TOKEN);
