# Fixed-destination TCP <-> filesystem Unix-socket bridge. No arbitrary target selection.
import asyncio, os, pathlib, sys, socket, subprocess
PORTS=(5173,54321)
async def transfer(reader, writer):
    try:
        while data:=await reader.read(65536):
            writer.write(data); await writer.drain()
        if writer.can_write_eof(): writer.write_eof()
    except (ConnectionError,OSError): pass
async def handle(reader,writer,connector):
    other=None
    try:
        incoming,other=await connector()
        await asyncio.gather(transfer(reader,other),transfer(incoming,writer))
    except (OSError,ConnectionError): pass
    finally:
        for w in (other,writer):
            if w is not None:
                w.close()
                try: await w.wait_closed()
                except (OSError,ConnectionError): pass
async def namespace(root,cmd):
    if len(subprocess.check_output(['ip','-o','link','show'],text=True).splitlines())!=1 or subprocess.check_output(['ip','route','show','default'],text=True).strip() or subprocess.check_output(['ip','-6','route','show','default'],text=True).strip():
        raise RuntimeError('Unexpected network interface')
    servers=[]
    try:
        for port in PORTS:
            async def connect(p=port):return await asyncio.open_unix_connection(str(root/f'p{p}.sock'))
            async def handler(r,w,c=connect):await handle(r,w,c)
            servers.append(await asyncio.start_server(handler,'127.0.0.1',port))
        child=await asyncio.create_subprocess_exec(*cmd)
        return await child.wait()
    finally:
        for server in servers:server.close()
        for server in servers:await server.wait_closed()
if __name__=='__main__':
    sys.exit(asyncio.run(namespace(pathlib.Path(sys.argv[1]),sys.argv[2:])))
