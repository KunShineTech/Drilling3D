using System;
using System.Windows;
using Microsoft.Web.WebView2.Wpf;
using System.Windows.Media;

class Program {
 [STAThread] static int Main(string[] args){
    bool smoke=Array.Exists(args,a=>a=="--smoke");
    var app=new Application();
    var browser=new WebView2();
    var window=new Window { Title="Drilling3D · 定向钻井可视化",Width=1500,Height=940,
      MinWidth=1024, MinHeight=680, Background=Brushes.Black,Content=browser,ShowInTaskbar=!smoke,Opacity=smoke?0:1,ShowActivated=!smoke,WindowState=smoke?WindowState.Normal:WindowState.Maximized };
    window.Loaded+=async (_,_)=>{
        try{
            await browser.EnsureCoreWebView2Async();
            browser.CoreWebView2.NavigationStarting+=(_,e)=>{
                if(!e.Uri.StartsWith("http://127.0.0.1:5188/"))e.Cancel=true;
            };
            browser.Source=new Uri("http://127.0.0.1:5188/");
            if(smoke){
                for(int i=0;i<40;i++){
                    await System.Threading.Tasks.Task.Delay(350);
                    if(await browser.ExecuteScriptAsync("!!document.querySelector('main canvas')?.getContext('webgl2') && document.querySelector('.md')?.innerText.includes('2543.49')")=="true"){
                        app.Shutdown(0);return;
                    }
                }
                app.Shutdown(2);
            }
        }catch(Exception ex){ if(!smoke)MessageBox.Show(ex.Message,"WebView2");app.Shutdown(1); }
    };
    window.Closed+=(_,_)=>browser.Dispose();
    return app.Run(window);
 }
}
