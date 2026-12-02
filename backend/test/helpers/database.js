const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const mongoose = require('mongoose');

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

const startDatabase = async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'muna-tests-'));
    const listener = net.createServer();
    await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
    const port = listener.address().port;
    await new Promise(resolve => listener.close(resolve));
    const child = spawn(process.env.MONGOD_BINARY || 'mongod', [
        '--dbpath', directory, '--bind_ip', '127.0.0.1', '--port', String(port),
        '--replSet', 'muna-test', '--logpath', path.join(directory, 'mongod.log'), '--quiet'
    ], { windowsHide: true, stdio: 'ignore' });
    let startupError;
    child.on('error', error => { startupError = error; });
    const stop = async () => {
        await mongoose.disconnect();
        if (child.exitCode === null && !startupError) {
            const exited = new Promise(resolve => child.once('exit', resolve));
            child.kill();
            await exited;
        }
        const resolved = path.resolve(directory);
        const temporaryRoot = path.resolve(os.tmpdir()) + path.sep;
        if (!resolved.startsWith(temporaryRoot) || !path.basename(resolved).startsWith('muna-tests-')) throw new Error('Unexpected test data directory');
        await fs.rm(resolved, { recursive: true, force: true });
    };
    try {
        const directUri = `mongodb://127.0.0.1:${port}/muna_test?directConnection=true`;
        const client = new mongoose.mongo.MongoClient(directUri, { serverSelectionTimeoutMS: 400 });
        const deadline = Date.now() + 30000;
        while (true) {
            if (startupError) throw startupError;
            if (child.exitCode !== null) throw new Error('Temporary mongod exited during startup');
            try { await client.connect(); break; }
            catch (error) { if (Date.now() > deadline) throw error; await pause(100); }
        }
        await client.db('admin').command({ replSetInitiate: { _id: 'muna-test', members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
        await client.close();
        await mongoose.connect(`mongodb://127.0.0.1:${port}/muna_test?replicaSet=muna-test`, { serverSelectionTimeoutMS: 30000 });
        return stop;
    } catch (error) {
        await stop();
        throw new Error(`Could not start isolated MongoDB. Install mongod or set MONGOD_BINARY. ${error.message}`);
    }
};

module.exports = { startDatabase };
