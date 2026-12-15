import Foundation
import Vision
import CoreGraphics
let args=CommandLine.arguments
func fail(_ text:String)->Never {FileHandle.standardError.write(Data((text+"\n").utf8));exit(1)}
guard args.count==7,let width=Int(args[1]),let height=Int(args[2]),let x=Double(args[3]),let y=Double(args[4]),let w=Double(args[5]),let h=Double(args[6]),width>0,height>0,width<=8192,height<=8192,w>0,h>0 else {fail("Invalid tracking region")}
let count=width*height*4,space=CGColorSpace(name:CGColorSpace.sRGB)!,handler=VNSequenceRequestHandler()
var observation=VNDetectedObjectObservation(boundingBox:CGRect(x:x,y:1-y-h,width:w,height:h)),frame=0
while true {var input=Data();do{while input.count<count {guard let part=try FileHandle.standardInput.read(upToCount:count-input.count),!part.isEmpty else {break};input.append(part)}}catch{fail(error.localizedDescription)};if input.isEmpty{break};if input.count != count{fail("Incomplete tracking frame")}
 do{try autoreleasepool {let provider=CGDataProvider(data:input as CFData)!,image=CGImage(width:width,height:height,bitsPerComponent:8,bitsPerPixel:32,bytesPerRow:width*4,space:space,bitmapInfo:CGBitmapInfo(rawValue:CGImageAlphaInfo.last.rawValue),provider:provider,decode:nil,shouldInterpolate:false,intent:.defaultIntent)!
 let request=VNTrackObjectRequest(detectedObjectObservation:observation);request.trackingLevel = .accurate
 try handler.perform([request],on:image)
 guard let result=request.results?.first as? VNDetectedObjectObservation,result.confidence>=0.2 else {throw NSError(domain:"Tracking",code:1,userInfo:[NSLocalizedDescriptionKey:"Subject lost at frame \(frame). Choose a tighter region with visible detail."])}
 observation=result;let b=result.boundingBox,data=try JSONSerialization.data(withJSONObject:["frame":frame,"x":b.midX,"y":1-b.midY,"width":b.width,"height":b.height,"confidence":Double(result.confidence)])
 FileHandle.standardOutput.write(data);FileHandle.standardOutput.write(Data([10]))
 }}catch{fail(error.localizedDescription)};frame+=1
}
