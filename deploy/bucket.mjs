// Server-side only. Sign one known release, never a path from an HTTP request.
import {AwsClient} from 'aws4fetch'

export function companionObject({endpoint,bucketName,region,urlStyle,accessKeyId,secretAccessKey},file){
  if(!/^humanoit-companion-cli-[0-9a-f]{16}\.zip$/.test(file))throw Error('Invalid Companion filename.')
  if(endpoint!=='https://t3.storageapi.dev'||!bucketName||!/^[a-z0-9-]{3,63}$/.test(bucketName)||
    !['virtual','virtual-host','path','path-style'].includes(urlStyle)||!region||!accessKeyId||!secretAccessKey)
    throw Error('Incomplete or unexpected Railway bucket configuration.')
  const base=new URL(endpoint)
  if(urlStyle.startsWith('virtual'))base.hostname=bucketName+'.'+base.hostname
  else base.pathname='/'+bucketName+'/'
  const key='companion/'+file
  const url=new URL(key,base)
  const client=new AwsClient({service:'s3',region,accessKeyId,secretAccessKey,retries:2})
  return {
    key,
    async location(method){
      if(!['GET','HEAD'].includes(method))throw Error('Invalid download method.')
      const request=await client.sign(url+'?X-Amz-Expires=300',{method,aws:{signQuery:true}})
      return request.url
    },
    request(method,options={}){
      return client.fetch(url,{...options,method,redirect:'error',signal:AbortSignal.timeout(60000)})
    }
  }
}

export function hostedDownload(env,manifest){
  if(manifest?.protocol!==1||manifest.downloads?.length!==1)throw Error('Expected a single CLI release.')
  const [item]=manifest.downloads
  if(item?.platform!=='cli'||item.arch!=='any'||!/^[a-f0-9]{64}$/.test(item.sha256)||
     item.file!=='humanoit-companion-cli-'+item.sha256.slice(0,16)+'.zip')throw Error('Invalid CLI release.')
  const {key,location}=companionObject({
    endpoint:env.AWS_ENDPOINT_URL,bucketName:env.AWS_S3_BUCKET_NAME,
    region:env.AWS_DEFAULT_REGION,urlStyle:env.AWS_S3_URL_STYLE||'virtual',
    accessKeyId:env.AWS_ACCESS_KEY_ID,secretAccessKey:env.AWS_SECRET_ACCESS_KEY
  },item.file)
  return {key,location}
}
