import os
for name in ('NO_PROXY', 'no_proxy'):
    if os.environ.get(name):
        os.environ[name] = ','.join(item for item in os.environ[name].split(',') if item.strip() != '[::1]')
import uvicorn
uvicorn.run('app.presentation.server:app', host='127.0.0.1', port=8000, workers=1)
